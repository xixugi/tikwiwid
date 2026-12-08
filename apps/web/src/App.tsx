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

const navigation = [
  { label: "Ringkasan", icon: LayoutDashboard, active: true },
  { label: "Koneksi", icon: Link2 },
  { label: "Aturan", icon: WandSparkles },
  { label: "Widget", icon: Box },
  { label: "Soundboard", icon: Volume2 },
  { label: "Simulator", icon: Gamepad2 },
]

const status = [
  { label: "TikTok LIVE", detail: "Belum terhubung" },
  { label: "OBS Studio", detail: "Belum terhubung" },
  { label: "Donasi", detail: "Belum dikonfigurasi" },
] as const

export function App() {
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
          {navigation.map(({ label, icon: Icon, active }) => (
            <button
              className={`nav-item${active ? " nav-item-active" : ""}`}
              type="button"
              key={label}
              aria-current={active ? "page" : undefined}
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
            <h1>Ringkasan live</h1>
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

        <section className="overview-grid">
          <article className="panel live-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Realtime</p>
                <h2>Event live</h2>
              </div>
              <span className="live-badge">Menunggu</span>
            </div>
            <div className="empty-state">
              <div className="empty-icon">
                <Radio size={22} />
              </div>
              <h3>Belum ada event</h3>
              <p>Hubungkan TikTok atau kirim event uji lewat Simulator.</p>
            </div>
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
        </section>
      </main>
    </div>
  )
}

export default App
