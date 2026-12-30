import { alertQueue } from "./alertQueue"
import { appendEvent } from "../../web/src/signal/session"
import { useEffect, useState } from "react"
import { appEventSchema, type AppEvent } from "@tikwiwid/shared"
import { LayerContent, layerStyle, matching } from "../../web/src/signal/Graphic"
import type { Scene } from "../../web/src/signal/model"

export function Output() {
  const [scene, set] = useState<Scene>(),
    [events, receive] = useState<Record<string, AppEvent[]>>({}),
    [time, seek] = useState(0),
    [now, clock] = useState(Date.now()),
    [scale, fit] = useState(1)
  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get("token"),
      id = new URLSearchParams(location.search).get("composition")
    if (!id || !token) return
    const url = new URL("/ws", location.href)
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:"
    url.search = new URLSearchParams({
      channel: "overlay",
      widget: "alert",
      composition: id,
      token,
    }).toString()
    let ws: WebSocket,
      done = false,
      retry = 500,
      timer = 0
    let output: Scene | undefined
    const seen = new Set<string>()
    const tasks = new Set<number>()
    const queues = new Map<string, ReturnType<typeof alertQueue>>()
    const sounds = new Set<HTMLAudioElement>()
    function play(url: string) {
      const audio = new Audio(url)
      sounds.add(audio)
      const cleanup = () => sounds.delete(audio)
      audio.onended = cleanup
      audio.onerror = cleanup
      void audio.play().catch(cleanup)
    }
    function onEvent(event: AppEvent) {
      if (done || !output || event.source === "simulator" || seen.has(event.id)) return
      seen.add(event.id)
      if (seen.size > 2048) seen.delete(seen.values().next().value!)
      for (const layer of output.sources) {
        const kind = layer.widgetKind,
          c = layer.widgetConfig
        if (!kind || !layer.visible || c?.enabled === false || !matching(kind, c ?? {}, [event]).length)
          continue
        const show = (current: AppEvent) => {
          clock(Date.now())
          receive((old) => ({ ...old, [layer.id]: appendEvent(kind, old[layer.id] ?? [], current) }))
          if (!c || !(c.sound || c.speak || c.mediaType === "audio")) return
          const task = window.setTimeout(() => {
            tasks.delete(task)
            if (c.sound) play(c.sound)
            if (c.mediaType === "audio" && c.mediaUrl) play(c.mediaUrl)
            if (c.speak && "speechSynthesis" in window)
              speechSynthesis.speak(
                new SpeechSynthesisUtterance(
                  current.type === "donation"
                    ? current.donorName
                    : (current.user?.nickname ?? current.type),
                ),
              )
          }, c.delay ?? 0)
          tasks.add(task)
        }
        if (kind === "alert" || kind === "tip-jar") {
          const queue = queues.get(layer.id) ?? alertQueue()
          queues.set(layer.id, queue)
          queue.add(event, (c?.delay ?? 0) + (c?.durationMs ?? 5000), show)
        } else show(event)
      }
    }
    function connect() {
      ws = new WebSocket(url)
      ws.onopen = () => {
        retry = 500
      }
      ws.onmessage = (m) => {
        if (done) return
        let msg
        try {
          msg = JSON.parse(m.data)
        } catch {
          return
        }
        if (!msg) return
        if (msg.type === "composition") {
          output = msg.scene
          set(msg.scene)
        }
        if (msg.type === "event") {
          const event = appEventSchema.safeParse(msg.event).data
          if (event) onEvent(event)
        }
      }
      ws.onclose = (e) => {
        if (!done && e.code !== 1008) {
          timer = window.setTimeout(connect, retry)
          retry = Math.min(15000, retry * 2)
        }
      }
    }
    connect()
    return () => {
      done = true
      queues.forEach((q) => q.clear())
      sounds.forEach((a) => a.pause())
      if ("speechSynthesis" in window) speechSynthesis.cancel()
      tasks.forEach(clearTimeout)
      clearTimeout(timer)
      ws.close()
    }
  }, [])
  useEffect(() => {
    if (!scene) return
    const resize = () =>
      fit(Math.min(innerWidth / (scene.width ?? 1920), innerHeight / (scene.height ?? 1080)))
    resize()
    addEventListener("resize", resize)
    const begin = performance.now(),
      a = scene.loopStart ?? 0,
      b = scene.loopEnd ?? scene.length ?? 6000
    let raf = 0
    function tick(t: number) {
      seek(a + (Math.max(0, t - begin) % (b - a)))
      raf = requestAnimationFrame(tick)
    }
    if (scene.sources.some((l) => l.effect || l.frames?.length)) raf = requestAnimationFrame(tick)
    const timer = scene.sources.some(
      (l) =>
        l.visible &&
        (l.widgetKind === "alert" ||
          l.widgetKind === "tip-jar" ||
          l.widgetConfig?.lifetime ||
          l.trigger === "Event"),
    )
      ? setInterval(() => clock(Date.now()), 120)
      : undefined
    return () => {
      removeEventListener("resize", resize)
      cancelAnimationFrame(raf)
      clearInterval(timer)
    }
  }, [scene])
  if (!scene) return null
  return (
    <div
      style={{
        position: "absolute",
        width: scene.width,
        height: scene.height,
        top: "50%",
        left: "50%",
        transform: "translate(-50%,-50%) scale(" + scale + ")",
        overflow: "hidden",
      }}
    >
      {scene.sources.map((l, i) => {
        const list = events[l.id] ?? []
        const event = list.at(-1)
        const triggered = l.trigger === "Event" && l.widgetKind
        if (triggered && !event) return null
        const t =
          triggered && event
            ? Math.max(0, Date.now() - event.timestamp - (l.widgetConfig?.delay ?? 0))
            : time
        return (
          <div key={l.id} style={layerStyle(l, t, i)}>
            <LayerContent layer={l} time={t} index={i} events={list} now={now} animate />
          </div>
        )
      })}
    </div>
  )
}
