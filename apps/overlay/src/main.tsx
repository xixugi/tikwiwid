import "@fontsource-variable/inter"
import "./overlay.css"
import { StrictMode } from "react"
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import type { OverlayAlertCommand } from "@tikwiwid/shared"
import { AlertBox } from "./components/AlertBox"
import { overlayWebSocketUrl, parseOverlayPacket } from "./lib/overlay-socket"

function Overlay() {
  const params = new URLSearchParams(window.location.search)
  const widget = params.get("widget") || "alert"
  const token = params.get("token")
  const [status, setStatus] = useState("Menghubungkan")
  const [command, setCommand] = useState<OverlayAlertCommand | null>(null)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    if (widget !== "alert" || !token) return

    let socket: WebSocket | undefined
    let stopped = false
    let reconnectTimer: number | undefined
    let exitTimer: number | undefined
    let hideTimer: number | undefined

    const clearAlertTimers = () => {
      if (exitTimer) window.clearTimeout(exitTimer)
      if (hideTimer) window.clearTimeout(hideTimer)
    }

    const connect = () => {
      socket = new WebSocket(overlayWebSocketUrl(token))
      socket.addEventListener("open", () => setStatus("Terhubung"))
      socket.addEventListener("message", (message) => {
        const packet = parseOverlayPacket(message.data)
        if (!packet) return

        clearAlertTimers()
        setLeaving(false)
        setCommand(packet.command)
        exitTimer = window.setTimeout(
          () => setLeaving(true),
          Math.max(packet.command.durationMs - 450, 0),
        )
        hideTimer = window.setTimeout(() => setCommand(null), packet.command.durationMs)
      })
      socket.addEventListener("close", () => {
        if (stopped) return
        setStatus("Menghubungkan")
        reconnectTimer = window.setTimeout(connect, 1500)
      })
    }
    connect()

    return () => {
      stopped = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      clearAlertTimers()
      socket?.close()
    }
  }, [token, widget])

  return (
    <main className="overlay-shell">
      {command ? <AlertBox command={command} leaving={leaving} /> : null}
      {!token ? <div className="overlay-state">Token overlay diperlukan</div> : null}
      {token && widget !== "alert" ? <div className="overlay-state">Widget tidak dikenal</div> : null}
      {token && widget === "alert" && status !== "Terhubung" ? (
        <span className="overlay-connection" aria-label={`Status koneksi: ${status}`}>
          {status}
        </span>
      ) : null}
    </main>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
)
