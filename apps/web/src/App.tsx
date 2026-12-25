import { WidgetsPage } from "./WidgetsPage"
import { StudioWorkspace } from "./StudioWorkspace"
import { OperationalPage } from "./OperationalPages"
import { describeAction } from "./RuleActions"
import type { RuleAction } from "@tikwiwid/shared"
import {RulesPage} from "./RulesPage"
import { ConnectionsPage, useConnections } from "./Connections"
import {
  Activity,
  Box,
  Command,
  Gamepad2,
  LayoutDashboard,
  Link2,
  Radio,
  Settings,
  SlidersHorizontal,
  Volume2,
  WandSparkles,
} from "lucide-react"
import { useEffect, useState } from "react"
import type { AppEvent } from "@tikwiwid/shared"

type Page = "Studio" | "Scenes" | "Sources" | "Widget Library" | "Alert Box" | "Overlay Editor" | "Animation Studio" | "Audio Mixer" | "Stream Chat" | "Event Activity" | "Media Library" | "Analytics" | "Settings" | "Koneksi" | "Aturan" | "Soundboard" | "Simulator"
type CollectionItem = { id: string; name: string; [key: string]: unknown }

const navigationSections = [
  {
    title: "Control",
    items: [
      { label: "Studio", icon: LayoutDashboard },
      { label: "Scenes", icon: Box },
      { label: "Sources", icon: Link2 },
    ],
  },
  {
    title: "Broadcast",
    items: [
      { label: "Widget Library", icon: Box },
      { label: "Alert Box", icon: Radio },
      { label: "Overlay Editor", icon: WandSparkles },
      { label: "Animation Studio", icon: WandSparkles },
      { label: "Audio Mixer", icon: Volume2 },
      { label: "Soundboard", icon: Volume2 },
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Stream Chat", icon: Radio },
      { label: "Event Activity", icon: Activity },
      { label: "Media Library", icon: Box },
      { label: "Analytics", icon: LayoutDashboard },
      { label: "Simulator", icon: Gamepad2 },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Koneksi", icon: Link2 },
      { label: "Aturan", icon: WandSparkles },
      { label: "Settings", icon: Settings },
    ],
  },
] as const

async function readCollection(path: "sounds"): Promise<CollectionItem[]> {
  const response = await fetch(`/api/${path}`)
  if (!response.ok) throw new Error(`Gagal memuat ${path}`)
  return (await response.json())[path] as CollectionItem[]
}

async function saveCollection(path: "sounds", items: CollectionItem[]) {
  await fetch(`/api/${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(items),
  })
}

function CollectionPage({
  kind,
  title,
  description,
  fields,
}: {
  kind: "sounds"
  title: string
  description: string
  fields: string[]
}) {
  const [items, setItems] = useState<CollectionItem[]>([])
  const [name, setName] = useState("")
  const [detail, setDetail] = useState("")

  useEffect(() => {
    readCollection(kind).then(setItems).catch(() => setItems([]))
  }, [kind])

  const add = async () => {
    if (!name.trim()) return
    const next = [...items, { id: crypto.randomUUID(), name: name.trim(), [fields[0]]: detail.trim() }]
    setItems(next)
    await saveCollection(kind, next)
    setName("")
    setDetail("")
  }

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div><p className="eyebrow">{kind}</p><h2>{title}</h2><p>{description}</p></div>
        <div className="inline-form">
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder={`Nama ${kind}`} />
          <input value={detail} onChange={(event) => setDetail(event.target.value)} placeholder={fields[0]} />
          <button type="button" onClick={add}>Tambah</button>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty-state compact"><h3>Belum ada {kind}</h3><p>Tambahkan item pertama dari formulir di atas.</p></div>
      ) : (
        <div className="item-grid">
          {items.map((item) => (
            <article className="item-card" key={item.id}>
              <strong>{item.name}</strong>
              <span>{String(item[fields[0]] ?? "")}</span>
              <button type="button" onClick={async () => {
                const next = items.filter((candidate) => candidate.id !== item.id)
                setItems(next)
                await saveCollection(kind, next)
              }}>Hapus</button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

type Preview = { name: string, actions: RuleAction[] }
function SimulatorPage({ publish }: { publish: (event: AppEvent) => Promise<Preview[]> }) {
  const [count, setCount] = useState(5)
  const [results, setResults] = useState<Preview[] | null>()

  const [kind, setKind] = useState<"chat" | "gift" | "donation">("chat")
  const [message, setMessage] = useState("Halo Tikwiwid!")
  const [busy, setBusy] = useState(false)

  const send = async () => {
    setBusy(true)
    const base = { id: crypto.randomUUID(), source: "simulator" as const, timestamp: Date.now(), user: { id: "sim", username: "tester", nickname: "Penguji" } }
    let event: AppEvent
    if (kind === "gift") event = { ...base, type: "gift", gift: { id: 1, name: "Rose", diamondValue: 1 }, count }
    else if (kind === "donation") event = { id: crypto.randomUUID(), source: "simulator", timestamp: Date.now(), type: "donation", amount: 10000, currency: "IDR", donorName: "Penguji", message }
    else event = { ...base, type: "chat", message }
    try {
      setResults(await publish(event))
    } catch {
      setResults(null)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="feature-page">
      <div className="feature-heading"><div><p className="eyebrow">Simulator</p><h2>Kirim event uji</h2><p>Event masuk riwayat. Aturan aktif hanya dipratinjau tanpa menjalankan aksi.</p></div></div>
      <div className="simulator-form" onChange={()=>setResults(undefined)}>
        {kind === "gift" && <label>Jumlah Rose<input type="number" min={1} value={count} onChange={e=>setCount(Number(e.target.value))}/></label>}
        <label>Jenis<select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="chat">Chat</option><option value="gift">Gift</option><option value="donation">Donasi</option></select></label>
        {kind !== "gift" && <label>Pesan<input value={message} onChange={(event) => setMessage(event.target.value)} /></label>}
        <button type="button" onClick={send} disabled={busy}>{busy ? "Mengirim..." : "Publikasikan"}</button>
      </div>
      {results === null && <p role="alert">Event gagal dikirim. Periksa input dan koneksi.</p>}
      {results && <div role="status">{results.length} aturan cocok
        {results.map((r,i)=><p key={i}>{r.name} · {r.actions.map(describeAction).join(" → ")}</p>)}
      </div>}
    </section>
  )
}

export function App() {
  const connections = useConnections()
  const [page, setPage] = useState<Page>("Studio")

  const publish = async (event: AppEvent) => {
    const response = await fetch("/api/events/publish", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(event) })
    if (!response.ok) throw new Error("Gagal mengirim event")
    return (await response.json()).rulePreviews
  }

  return (
    <div className="dashboard-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Radio size={17} /></div><div><strong>Tikwiwid</strong><span>Stream Toolkit</span></div></div>
        <nav className="nav-list">
          {navigationSections.map((section) => (
            <div className="nav-section" key={section.title}>
              <div className="nav-section-title">{section.title}</div>
              {section.items.map(({ label, icon: Icon }) => (
                <button key={label} type="button" className={`nav-item${page === label ? " nav-item-active" : ""}`} onClick={() => setPage(label)}><Icon size={17} /><span>{label}</span></button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <main className={`main-content${["Scenes","Sources","Alert Box","Overlay Editor","Animation Studio","Audio Mixer","Stream Chat","Event Activity","Media Library","Analytics","Settings"].includes(page) ? " operational-content" : ""}${page === "Studio" || page === "Widget Library" ? " fullscreen-content" : ""}`}>
        {page === "Studio" && <StudioWorkspace />}
        {page !== "Studio" && page !== "Widget Library" && (
          <header className="topbar">
            <div><p className="eyebrow">Workspace</p><h1>{page}</h1></div>
            <div className="topbar-actions"><button className="command-button" type="button" onClick={() => setPage("Studio")}><Command size={14} /><span>Studio</span><kbd>Esc</kbd></button><button className="icon-button" type="button" aria-label="Pengaturan" onClick={() => setPage("Settings")}><SlidersHorizontal size={17} /></button></div>
          </header>
        )}
        {page === "Koneksi" && <ConnectionsPage data={connections} />}
        {page === "Aturan" && <RulesPage />}
        {page === "Widget Library" && <WidgetsPage />}
        {page === "Soundboard" && <CollectionPage kind="sounds" title="Soundboard" description="Kelola nama dan sumber audio." fields={["source"]} />}
        {page === "Simulator" && <SimulatorPage publish={publish} />}
        {["Scenes","Sources","Alert Box","Overlay Editor","Animation Studio","Audio Mixer","Stream Chat","Event Activity","Media Library","Analytics","Settings"].includes(page) && (
          <OperationalPage page={page as "Scenes" | "Sources" | "Alert Box" | "Overlay Editor" | "Animation Studio" | "Audio Mixer" | "Stream Chat" | "Event Activity" | "Media Library" | "Analytics" | "Settings"} />
        )}
      </main>
    </div>
  )
}

export default App
