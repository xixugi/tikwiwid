import "@fontsource-variable/inter"
import "./overlay.css"
import { StrictMode } from "react"
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"

function Overlay() {
  const params = new URLSearchParams(window.location.search)
  const widget = params.get("widget") ?? "alert"
  const token = params.get("token")
  const [status, setStatus] = useState(token ? "Menghubungkan..." : "Token diperlukan")

  useEffect(() => {
    if (!token) {
      return
    }

    let socket: WebSocket | undefined
    let stopped = false
    let timer: number | undefined
    const connect = () => {
      socket = new WebSocket(`ws://127.0.0.1:3000/ws?channel=overlay&token=${encodeURIComponent(token)}`)
      socket.addEventListener("open", () => setStatus("Terhubung"))
      socket.addEventListener("close", () => {
        if (stopped) return
        setStatus("Menghubungkan...")
        timer = window.setTimeout(connect, 1500)
      })
    }
    connect()
    return () => {
      stopped = true
      if (timer) window.clearTimeout(timer)
      socket?.close()
    }
  }, [token])

  return (
    <main className="overlay-shell">
      <div className="overlay-card">
        <span className="overlay-kicker">WIDGET AKTIF</span>
        <strong>{widget}</strong>
        <span className="overlay-status">{status}</span>
      </div>
    </main>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
)
