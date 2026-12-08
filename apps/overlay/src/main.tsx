import "@fontsource-variable/inter"
import "./overlay.css"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

function Overlay() {
  const params = new URLSearchParams(window.location.search)
  const widget = params.get("widget") ?? "alert"

  return (
    <main className="overlay-shell">
      <div className="overlay-card">
        <span className="overlay-kicker">WIDGET AKTIF</span>
        <strong>{widget}</strong>
      </div>
    </main>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Overlay />
  </StrictMode>,
)
