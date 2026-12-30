import { useEffect, useRef, useState } from "react"
import { readSettings, saveSetting } from "./studioSettings"
const labels = { microphone: "Microphone", desktop: "Desktop Audio", media: "Local file", master: "Master" }
type Input = Exclude<keyof typeof labels, "master">
type Channel = { id: Input; gain: number; muted: boolean; solo: boolean }
type Mix = { channels: Channel[]; master: number; masterMuted?: boolean }
const inputs: Input[] = ["microphone", "desktop", "media"]
const clamp = (n: number) => Math.min(100, Math.max(0, n))
export function restoreMix(settings: Record<string, string>): Mix {
  const data = JSON.parse(settings.studio_mixer || "{}")
  const legacy: [string, number][] = settings.studio_mixer ? [] : JSON.parse(settings.mixer || "[]")
  const muted: string[] = settings.studio_mixer ? [] : JSON.parse(settings["mixer-muted"] || "[]")
  return {
    master: clamp(data.master ?? 100),
    masterMuted: !!data.masterMuted,
    channels: inputs.map((id, i) => {
      const channel = data.channels?.find((c: Channel) => c.id === id)
      return {
        id,
        gain: clamp(channel?.gain ?? legacy[i]?.[1] ?? (id === "media" ? 70 : 0)),
        muted: channel?.muted ?? muted.includes(legacy[i]?.[0]),
        solo: !!channel?.solo,
      }
    }),
  }
}
function makeBus() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  const meter = ctx.createAnalyser()
  const sink = ctx.createMediaStreamDestination()
  master.connect(meter).connect(sink)
  const nodes = new Map<Input, { gain: GainNode; meter: AnalyserNode; release: () => void }>()
  function stop(id: Input) {
    const n = nodes.get(id)
    nodes.delete(id)
    if (n) {
      n.gain.disconnect()
      n.meter.disconnect()
      n.release()
    }
  }
  function start(id: Input, node: AudioNode, release: () => void) {
    stop(id)
    const gain = ctx.createGain(),
      meter = ctx.createAnalyser()
    gain.gain.value = 0
    node.connect(gain).connect(meter).connect(master)
    nodes.set(id, {
      gain,
      meter,
      release: () => {
        node.disconnect()
        release()
      },
    })
  }
  return {
    ctx,
    nodes,
    master,
    meter,
    start,
    stop,
    close() {
      inputs.forEach(stop)
      sink.stream.getTracks().forEach((t) => t.stop())
      void ctx.close()
    },
  }
}
function Meter({ node }: { node?: AnalyserNode }) {
  const peak = useRef<HTMLMeterElement>(null),
    rms = useRef<HTMLMeterElement>(null)
  useEffect(() => {
    if (!node) return
    const samples = new Float32Array(node.fftSize)
    const timer = setInterval(() => {
      if (document.hidden) return
      node.getFloatTimeDomainData(samples)
      let p = 0,
        total = 0
      for (const x of samples) {
        p = Math.max(p, Math.abs(x))
        total += x * x
      }
      if (peak.current) peak.current.value = p
      if (rms.current) rms.current.value = Math.sqrt(total / samples.length)
    }, 50)
    return () => clearInterval(timer)
  }, [node])
  return node ? (
    <div className="meter-pair">
      <meter ref={peak} title="Peak" min={0} max={1} value={0} />
      <meter ref={rms} title="RMS" min={0} max={1} value={0} />
    </div>
  ) : (
    <small>Disconnected</small>
  )
}
export function AudioMixer() {
  const [mix, set] = useState<Mix>()
  const [message, report] = useState("")
  const [pending, wait] = useState(false)
  const [monitor, listen] = useState(false)
  const bus = useRef<ReturnType<typeof makeBus> | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const [revision, refresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    readSettings(undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set(restoreMix(data))
      })
      .catch(() => {
        if (!controller.signal.aborted) report("Mixer settings unavailable")
      })
    return () => {
      controller.abort()
      bus.current?.close()
      bus.current = null
    }
  }, [])
  useEffect(() => {
    const b = bus.current
    if (!b || !mix) return
    b.master.gain.value = mix.masterMuted ? 0 : mix.master / 100
    const solo = mix.channels.some((c) => c.solo)
    for (const c of mix.channels) {
      const n = b.nodes.get(c.id)
      if (n) n.gain.gain.value = c.muted || (solo && !c.solo) ? 0 : c.gain / 100
    }
  }, [mix, revision])
  function change(next: Mix) {
    set(next)
    void saveSetting("studio_mixer", JSON.stringify(next)).catch(() =>
      report("Mixer settings could not be saved"),
    )
  }
  async function connect(id: Input, media?: File) {
    report("")
    if (bus.current?.nodes.has(id)) {
      bus.current.stop(id)
      refresh((n) => n + 1)
      return
    }
    if (id === "media" && !media) {
      file.current?.click()
      return
    }
    wait(true)
    try {
      const b = (bus.current ??= makeBus())
      await b.ctx.resume()
      if (bus.current !== b) return
      const ended = () => {
        if (bus.current === b) {
          b.stop(id)
          refresh((n) => n + 1)
        }
      }
      if (media) {
        const buffer = await b.ctx.decodeAudioData(await media.arrayBuffer())
        if (bus.current !== b) return
        const source = b.ctx.createBufferSource()
        source.buffer = buffer
        source.onended = ended
        b.start(id, source, () => {
          source.onended = null
          source.stop()
        })
        source.start()
      } else {
        const stream =
          id === "microphone"
            ? await navigator.mediaDevices.getUserMedia({ audio: true })
            : await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        const release = () => stream.getTracks().forEach((t) => t.stop())
        if (bus.current !== b || !stream.getAudioTracks().length) {
          release()
          throw Error()
        }
        stream.getTracks().forEach((t) => t.addEventListener("ended", ended, { once: true }))
        try {
          b.start(id, b.ctx.createMediaStreamSource(stream), release)
        } catch (e) {
          release()
          throw e
        }
      }
      refresh((n) => n + 1)
    } catch {
      report("No audio input. Check sharing permissions or file format.")
    } finally {
      wait(false)
    }
  }
  if (!mix) return <p role="status">{message || "Loading mixer…"}</p>
  const b = bus.current
  return (
    <div className="studio-audio-mixer">
      <div className="mixer-heading">
        <b>Local audio</b>
        <span>{message || "Peak / RMS · headphones recommended"}</span>
        <button
          disabled={!b}
          aria-pressed={monitor}
          onClick={() => {
            if (!b) return
            if (monitor) b.master.disconnect(b.ctx.destination)
            else b.master.connect(b.ctx.destination)
            listen(!monitor)
          }}
        >
          Monitor {monitor ? "on" : "off"}
        </button>
      </div>
      <input
        hidden
        type="file"
        ref={file}
        accept="audio/*"
        aria-label="Local audio file"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void connect("media", f)
          e.target.value = ""
        }}
      />
      <div className="mixer-rows">
        {[
          ...mix.channels,
          { id: "master" as const, gain: mix.master, muted: !!mix.masterMuted, solo: false },
        ].map(({ id, gain, muted, solo }) => {
          const input = id !== "master" ? id : undefined
          const node = input ? b?.nodes.get(input)?.meter : b?.nodes.size ? b.meter : undefined
          const patch = (values: Partial<Channel>) =>
            change(
              input
                ? { ...mix, channels: mix.channels.map((c) => (c.id === id ? { ...c, ...values } : c)) }
                : { ...mix, master: values.gain ?? gain, masterMuted: values.muted ?? muted },
            )
          return (
            <div className="studio-mixer-row" key={id}>
              <b>{labels[id]}</b>
              <Meter node={node} />
              <input
                type="range"
                aria-label={labels[id] + " gain"}
                min="0"
                max="100"
                value={gain}
                onChange={(e) => patch({ gain: Number(e.target.value) })}
              />
              <output>{gain}%</output>
              <button
                aria-label={(muted ? "Unmute " : "Mute ") + labels[id]}
                aria-pressed={muted}
                className={muted ? "active mute" : ""}
                onClick={() => patch({ muted: !muted })}
              >
                M
              </button>
              {input && (
                <>
                  <button
                    aria-label={"Solo " + labels[id]}
                    aria-pressed={solo}
                    className={solo ? "active solo" : ""}
                    onClick={() => patch({ solo: !solo })}
                  >
                    S
                  </button>
                  <button
                    disabled={pending}
                    aria-label={(node ? "Stop " : "Connect ") + labels[id]}
                    onClick={() => void connect(input)}
                  >
                    {node ? "Stop" : id === "media" ? "Open" : "Connect"}
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
