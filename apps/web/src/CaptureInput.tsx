import { useEffect, useRef, useState } from "react"

export function CaptureInput({
  kind,
  frameRate,
  includeAudio,
}: {
  kind: "camera" | "screen"
  frameRate?: number
  includeAudio?: boolean
}) {
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const [state, setState] = useState<"idle" | "pending" | "active" | "failed">("idle")
  function release() {
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
  }
  useEffect(() => release, [])
  async function start() {
    setState("pending")
    try {
      const input =
        kind === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: !!includeAudio })
          : await navigator.mediaDevices.getUserMedia({ video: frameRate ? { frameRate } : true })
      if (!video.current) {
        input.getTracks().forEach((track) => track.stop())
        return
      }
      stream.current = input
      video.current.srcObject = input
      input.getVideoTracks()[0].onended = () => {
        if (stream.current === input) {
          release()
          setState("idle")
        }
      }
      setState("active")
    } catch {
      setState("failed")
    }
  }
  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      <video
        ref={video}
        autoPlay
        playsInline
        muted
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
      <button
        type="button"
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          left: 4,
          top: 4,
          padding: 6,
          color: "white",
          background: "#17191cde",
          pointerEvents: "auto",
        }}
        disabled={state === "pending"}
        onClick={() => {
          if (state === "active") {
            release()
            setState("idle")
          } else void start()
        }}
      >
        {state === "failed"
          ? "Retry"
          : state === "active"
            ? "Stop"
            : state === "pending"
              ? "Waiting for permission…"
              : "Start"}{" "}
        {kind}
      </button>
    </div>
  )
}
