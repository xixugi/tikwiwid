import {
  Box,
  CircleGauge,
  Command,
  Gamepad2,
  LayoutDashboard,
  Link2,
  Radio,
  Settings,
  SlidersHorizontal,
  Volume2,
  WandSparkles,
  Zap,
} from "lucide-react"
import { useEffect, useState } from "react"
import type { AppEvent } from "@tikwiwid/shared"
import { ConnectionsPage } from "@/features/connections/ConnectionsPage"
import { SimulatorPage } from "@/features/simulator/SimulatorPage"
import {
  appendEvent,
  dashboardWebSocketUrl,
  eventLabel,
  fetchEvents,
  parseEventPacket,
} from "@/lib/events"

type AppPage = "overview" | "connections" | "simulator"

const navigation: Array<{ label: string; icon: typeof LayoutDashboard; page: AppPage | null }> = [
  { label: "Ringkasan", icon: LayoutDashboard, page: "overview" },
  { label: "Koneksi", icon: Link2, page: "connections" },
  { label: "Aturan", icon: WandSparkles, page: null },
  { label: "Widget", icon: Box, page: null },
  { label: "Soundboard", icon: Volume2, page: null },
  { label: "Simulator", icon: Gamepad2, page: "simulator" },
]

const status = [
  { label: "TikTok LIVE", detail: "Belum terhubung" },
  { label: "OBS Studio", detail: "Belum terhubung" },
  { label: "Donasi", detail: "Belum dikonfigurasi" },
] as const

export function App() {
  const [activePage, setActivePage] = useState<AppPage>("overview")
  const [events, setEvents] = useState<AppEvent[]>([])
  const [historyStatus, setHistoryStatus] = useState<"loading" | "ready" | "error">("loading")
  const [historyError, setHistoryError] = useState("")
  const [historyRequest, setHistoryRequest] = useState(0)
  const [socketStatus, setSocketStatus] = useState<"connecting" | "connected" | "reconnecting">(
    "connecting",
  )

  useEffect(() => {
    const controller = new AbortController()

    fetchEvents(50, controller.signal)
      .then((initialEvents) => {
        if (controller.signal.aborted) return
        setEvents((current) =>
          current.reduce((merged, event) => appendEvent(merged, event), initialEvents.slice(-50)),
        )
        setHistoryStatus("ready")
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setHistoryError(error instanceof Error ? error.message : "Riwayat event gagal dimuat")
        setHistoryStatus("error")
      })

    return () => controller.abort()
  }, [historyRequest])

  useEffect(() => {
    let socket: WebSocket | undefined
    let reconnectTimer: number | undefined
    let stopped = false

    const connect = () => {
      socket = new WebSocket(dashboardWebSocketUrl())
      socket.addEventListener("open", () => setSocketStatus("connected"))
      socket.addEventListener("message", (message) => {
        const event = parseEventPacket(message.data)
        if (event) setEvents((current) => appendEvent(current, event))
      })
      socket.addEventListener("close", () => {
        if (stopped) return
        setSocketStatus("reconnecting")
        reconnectTimer = window.setTimeout(connect, 1500)
      })
    }

    connect()
    return () => {
      stopped = true
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [])

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <Radio size={17} strokeWidth={2.4} />
          </div>
          <div>
            <strong>Tikwiwid</strong>
            <span>Stream Toolkit</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navigasi utama">
          {navigation.map(({ label, icon: Icon, page }) => (
            <button
              className={`nav-item${page === activePage ? " nav-item-active" : ""}`}
              type="button"
              key={label}
              aria-current={page === activePage ? "page" : undefined}
              aria-disabled={page === null}
              disabled={page === null}
              onClick={() => {
                if (page) setActivePage(page)
              }}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <button className="settings-link" type="button">
          <Settings size={17} />
          <span>Pengaturan</span>
        </button>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <p className="eyebrow">Dashboard</p>
            <h1>
              {activePage === "overview"
                ? "Ringkasan live"
                : activePage === "connections"
                  ? "Koneksi"
                  : "Simulator"}
            </h1>
          </div>
          <div className="topbar-actions">
            <button className="command-button" type="button">
              <Command size={14} />
              <span>Perintah</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button className="icon-button" type="button" aria-label="Pengaturan cepat">
              <SlidersHorizontal size={17} />
            </button>
          </div>
        </header>

        <section className="status-grid" aria-label="Status koneksi">
          {status.map((item) => (
            <article className="status-card" key={item.label}>
              <div className="status-dot" />
              <div>
                <span>{item.label}</span>
                <strong>{item.detail}</strong>
              </div>
              <Zap className="status-zap" size={15} />
            </article>
          ))}
        </section>

        {activePage === "connections" ? <ConnectionsPage /> : null}
        {activePage === "simulator" ? <SimulatorPage /> : null}
        {activePage === "overview" ? <section className="overview-grid">
          <article className="panel live-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Realtime</p>
                <h2>Event live</h2>
              </div>
              <span className={`live-badge ${socketStatus}`}>
                {socketStatus === "connected"
                  ? "Terhubung"
                  : socketStatus === "reconnecting"
                    ? "Menghubungkan kembali"
                    : "Menghubungkan"}
              </span>
            </div>
            {historyStatus === "loading" && events.length === 0 ? (
              <div className="feed-state" role="status">
                <div className="loading-spinner" />
                <h3>Memuat riwayat event</h3>
                <p>Mengambil event terakhir dari server.</p>
              </div>
            ) : historyStatus === "error" && events.length === 0 ? (
              <div className="feed-state feed-state-error" role="alert">
                <div className="empty-icon">
                  <Radio size={22} />
                </div>
                <h3>Riwayat tidak tersedia</h3>
                <p>{historyError}</p>
                <button
                  className="retry-button"
                  type="button"
                  onClick={() => {
                    setHistoryStatus("loading")
                    setHistoryError("")
                    setHistoryRequest((value) => value + 1)
                  }}
                >
                  Coba lagi
                </button>
              </div>
            ) : events.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon">
                  <Radio size={22} />
                </div>
                <h3>Belum ada event</h3>
                <p>Hubungkan TikTok atau kirim event uji lewat Simulator.</p>
              </div>
            ) : (
              <div>
                {historyStatus === "error" ? (
                  <p className="feed-notice" role="status">
                    {historyError}. Event realtime tetap ditampilkan.
                  </p>
                ) : null}
                <div className="event-feed" aria-live="polite">
                  {events.toReversed().map((event) => (
                    <article className="event-row" key={event.id}>
                      <span className={`event-type event-type-${event.type}`}>{event.type}</span>
                      <div>
                        <strong>{event.user?.nickname ?? eventLabel(event)}</strong>
                        {event.user ? <p>{eventLabel(event)}</p> : null}
                      </div>
                      <time dateTime={new Date(event.timestamp).toISOString()}>
                        {new Date(event.timestamp).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </article>

          <article className="panel session-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Sesi saat ini</p>
                <h2>Statistik</h2>
              </div>
              <CircleGauge size={18} />
            </div>
            <div className="metric-grid">
              <div className="metric">
                <span>Penonton</span>
                <strong>0</strong>
              </div>
              <div className="metric">
                <span>Gift</span>
                <strong>0</strong>
              </div>
              <div className="metric">
                <span>Diamond</span>
                <strong>0</strong>
              </div>
              <div className="metric">
                <span>Donasi</span>
                <strong>Rp0</strong>
              </div>
            </div>
          </article>
        </section> : null}
      </main>
    </div>
  )
}

export default App
