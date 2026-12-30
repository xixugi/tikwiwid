import { safeUrl } from "./sourceLibrary"
import { Component, lazy, Suspense, useRef, type ReactNode } from "react"
const Editor = lazy(() => import("./signal/Editor").then((m) => ({ default: m.Editor })))
const WidgetsPage = lazy(() => import("./WidgetsPage").then((m) => ({ default: m.WidgetsPage })))
import { StudioWorkspace } from "./StudioWorkspace"
import { OperationalPage } from "./OperationalPages"
import { describeAction } from "./RuleActions"
import type { RuleAction } from "@tikwiwid/shared"
import { RulesPage } from "./RulesPage"
import { ConnectionsPage, useConnections } from "./Connections"
import {
  Activity,
  Workflow,
  ChartColumn,
  Images,
  MessageSquare,
  AudioLines,
  Clapperboard,
  Bell,
  Layers,
  PanelsTopLeft,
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

type Page =
  | "Studio"
  | "Scenes"
  | "Sources"
  | "Widget Library"
  | "Alert Box"
  | "Overlay Editor"
  | "Animation Studio"
  | "Audio Mixer"
  | "Stream Chat"
  | "Event Activity"
  | "Media Library"
  | "Analytics"
  | "Settings"
  | "Koneksi"
  | "Aturan"
  | "Soundboard"
  | "Simulator"
type CollectionItem = { id: string; name: string; [key: string]: unknown }

const navigationSections = [
  {
    title: "Workspace",
    items: [
      { label: "Studio", icon: LayoutDashboard },
      { label: "Scenes", icon: PanelsTopLeft },
      { label: "Sources", icon: Layers },
    ],
  },
  {
    title: "Design",
    items: [
      { label: "Widget Library", icon: Box },
      { label: "Overlay Editor", icon: WandSparkles },
      { label: "Alert Box", icon: Bell },
      { label: "Animation Studio", icon: Clapperboard },
      { label: "Media Library", icon: Images },
    ],
  },
  {
    title: "Interaction",
    items: [
      { label: "Aturan", icon: Workflow },
      { label: "Stream Chat", icon: MessageSquare },
      { label: "Event Activity", icon: Activity },
      { label: "Simulator", icon: Gamepad2 },
    ],
  },
  {
    title: "Audio & Media",
    items: [
      { label: "Audio Mixer", icon: AudioLines },
      { label: "Soundboard", icon: Volume2 },
    ],
  },
  {
    title: "Management",
    items: [
      { label: "Analytics", icon: ChartColumn },
      { label: "Koneksi", icon: Link2 },
      { label: "Settings", icon: Settings },
    ],
  },
] as const
const pages = navigationSections.flatMap(
  (group) => [...group.items] as { label: Page; icon: typeof Radio }[],
)
function route(): Page {
  return pages.find((item) => encodeURIComponent(item.label) === location.hash.slice(1))?.label ?? "Studio"
}
class PageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <section role="alert">
        Unable to display this page. <button onClick={() => location.reload()}>Reload</button>
      </section>
    ) : (
      this.props.children
    )
  }
}

async function readCollection(path: "sounds"): Promise<CollectionItem[]> {
  const response = await fetch(`/api/${path}`)
  if (!response.ok) throw new Error(`Gagal memuat ${path}`)
  return (await response.json())[path] as CollectionItem[]
}

async function saveCollection(path: "sounds", items: CollectionItem[]) {
  const response = await fetch(`/api/${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(items),
  })
  if (!response.ok) throw Error("Could not save sounds")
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

  const [busy, setBusy] = useState(true)
  const [error, report] = useState("")
  async function persist(next: CollectionItem[]) {
    setBusy(true)
    try {
      await saveCollection(kind, next)
      setItems(next)
      report("")
      return true
    } catch {
      report("Soundboard changes could not be saved.")
      return false
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    readCollection(kind)
      .then((data) => {
        setItems(data)
        setBusy(false)
      })
      .catch(() => report("Soundboard unavailable. Reload to retry."))
  }, [kind])

  const add = async () => {
    if (!name.trim() || !safeUrl(detail.trim())) {
      report("Enter a name and HTTP(S) audio URL.")
      return
    }
    const next = [...items, { id: crypto.randomUUID(), name: name.trim(), [fields[0]]: detail.trim() }]
    if (!(await persist(next))) return
    setName("")
    setDetail("")
  }

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div>
          <p className="eyebrow">{kind}</p>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="inline-form">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={`Nama ${kind}`}
          />
          <input
            value={detail}
            onChange={(event) => setDetail(event.target.value)}
            placeholder={fields[0]}
          />
          <button disabled={busy} type="button" onClick={add}>
            Tambah
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {busy ? null : items.length === 0 ? (
        <div className="empty-state compact">
          <h3>Belum ada {kind}</h3>
          <p>Tambahkan item pertama dari formulir di atas.</p>
        </div>
      ) : (
        <div className="item-grid">
          {items.map((item) => (
            <article className="item-card" key={item.id}>
              <strong>{item.name}</strong>
              <span>{String(item[fields[0]] ?? "")}</span>
              {safeUrl(item[fields[0]]) && (
                <audio
                  style={{ width: "100%" }}
                  controls
                  preload="none"
                  src={safeUrl(item[fields[0]])}
                  onError={() => report("Audio unavailable: " + item.name)}
                />
              )}
              <button
                type="button"
                onClick={async () => {
                  const next = items.filter((candidate) => candidate.id !== item.id)
                  await persist(next)
                }}
              >
                Hapus
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}

type Preview = { name: string; actions: RuleAction[] }
function SimulatorPage({ publish }: { publish: (event: AppEvent) => Promise<Preview[]> }) {
  const [count, setCount] = useState(5)
  const [results, setResults] = useState<Preview[] | null>()

  const [kind, setKind] = useState<"chat" | "gift" | "donation">("chat")
  const [message, setMessage] = useState("Halo Tikwiwid!")
  const [busy, setBusy] = useState(false)

  const send = async () => {
    setBusy(true)
    const base = {
      id: crypto.randomUUID(),
      source: "simulator" as const,
      timestamp: Date.now(),
      user: { id: "sim", username: "tester", nickname: "Penguji" },
    }
    let event: AppEvent
    if (kind === "gift")
      event = { ...base, type: "gift", gift: { id: 1, name: "Rose", diamondValue: 1 }, count }
    else if (kind === "donation")
      event = {
        id: crypto.randomUUID(),
        source: "simulator",
        timestamp: Date.now(),
        type: "donation",
        amount: 10000,
        currency: "IDR",
        donorName: "Penguji",
        message,
      }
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
      <div className="feature-heading">
        <div>
          <p className="eyebrow">Simulator</p>
          <h2>Kirim event uji</h2>
          <p>Event masuk riwayat. Aturan aktif hanya dipratinjau tanpa menjalankan aksi.</p>
        </div>
      </div>
      <div className="simulator-form" onChange={() => setResults(undefined)}>
        {kind === "gift" && (
          <label>
            Jumlah Rose
            <input type="number" min={1} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </label>
        )}
        <label>
          Jenis
          <select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}>
            <option value="chat">Chat</option>
            <option value="gift">Gift</option>
            <option value="donation">Donasi</option>
          </select>
        </label>
        {kind !== "gift" && (
          <label>
            Pesan
            <input value={message} onChange={(event) => setMessage(event.target.value)} />
          </label>
        )}
        <button type="button" onClick={send} disabled={busy}>
          {busy ? "Mengirim..." : "Publikasikan"}
        </button>
      </div>
      {results === null && <p role="alert">Event gagal dikirim. Periksa input dan koneksi.</p>}
      {results && (
        <div role="status">
          {results.length} aturan cocok
          {results.map((r, i) => (
            <p key={i}>
              {r.name} · {r.actions.map(describeAction).join(" → ")}
            </p>
          ))}
        </div>
      )}
    </section>
  )
}

export function App() {
  const connections = useConnections()
  const [page, show] = useState<Page>(route)
  const [compact, toggle] = useState(() => {
    try {
      return localStorage.getItem("tikwiwid.compact") === "yes"
    } catch {
      return false
    }
  })
  const palette = useRef<HTMLDialogElement>(null)
  const [query, search] = useState("")
  const matches = pages.filter((p) => p.label.toLowerCase().includes(query.toLowerCase().trim()))
  function setPage(next: Page) {
    if (next !== page) history.pushState(null, "", "#" + encodeURIComponent(next))
    show(next)
    palette.current?.close()
  }
  useEffect(() => {
    function back() {
      focus(undefined)
      show(route())
    }
    function command(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        search("")
        palette.current?.showModal()
        palette.current?.querySelector("input")?.focus()
      }
    }
    window.addEventListener("hashchange", back)
    window.addEventListener("keydown", command)
    return () => {
      window.removeEventListener("hashchange", back)
      window.removeEventListener("keydown", command)
    }
  }, [])

  const [focusId, focus] = useState<string>()
  const creative = [
    "Sources",
    "Widget Library",
    "Overlay Editor",
    "Animation Studio",
    "Alert Box",
  ].includes(page)
  const publish = async (event: AppEvent) => {
    const response = await fetch("/api/events/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    })
    if (!response.ok) throw new Error("Gagal mengirim event")
    return (await response.json()).rulePreviews
  }

  return (
    <div className="dashboard-shell" data-compact={compact}>
      <dialog ref={palette} className="palette" aria-label="Go to page">
        <input
          type="search"
          placeholder="Find a page…"
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matches.length) {
              focus(undefined)
              setPage(matches[0].label)
            }
          }}
        />
        {matches.map(({ label, icon: Icon }) => (
          <button
            key={label}
            onClick={() => {
              focus(undefined)
              setPage(label)
            }}
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
        {!matches.length && <p>No matching pages</p>}
        <button onClick={() => palette.current?.close()}>Close · Esc</button>
      </dialog>
      <aside className="sidebar">
        <div className="brand">
          <button
            className="brand-mark"
            title="Toggle sidebar"
            onClick={() => {
              toggle(!compact)
              try {
                localStorage.setItem("tikwiwid.compact", compact ? "no" : "yes")
              } catch {}
            }}
          >
            <Radio size={17} />
          </button>
          <div>
            <strong>Tikwiwid</strong>
            <span>Stream Toolkit</span>
          </div>
        </div>
        <button
          className="open-palette"
          title="Search pages · Ctrl/⌘ K"
          onClick={() => {
            search("")
            palette.current?.showModal()
          }}
        >
          <Command size={15} />
          <span>Search · ⌘ K</span>
        </button>
        <nav className="nav-list">
          {navigationSections.map((section) => (
            <div className="nav-section" key={section.title}>
              <div className="nav-section-title">{section.title}</div>
              {section.items.map(({ label, icon: Icon }) => (
                <button
                  key={label}
                  type="button"
                  title={label}
                  aria-label={label}
                  aria-current={page === label ? "page" : undefined}
                  className={`nav-item${page === label ? " nav-item-active" : ""}`}
                  onClick={() => {
                    focus(undefined)
                    setPage(label)
                  }}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <PageBoundary key={page}>
        <Suspense fallback={<main>Loading…</main>}>
          <main
            className={
              creative
                ? "main-content fullscreen-content"
                : page === "Studio"
                  ? "main-content"
                  : "main-content dashboard-page"
            }
          >
            {page === "Studio" && <StudioWorkspace focusId={focusId} />}
            {page !== "Studio" && !creative && (
              <header className="topbar">
                <h1 className="sg-brand">{page}</h1>
                <div className="topbar-actions">
                  <button className="command-button" type="button" onClick={() => setPage("Studio")}>
                    <Command size={14} />
                    <span>Studio</span>
                  </button>
                  <button
                    className="icon-button"
                    type="button"
                    aria-label="Pengaturan"
                    onClick={() => setPage("Settings")}
                  >
                    <SlidersHorizontal size={17} />
                  </button>
                </div>
              </header>
            )}
            {page === "Koneksi" && <ConnectionsPage data={connections} />}
            {page === "Aturan" && <RulesPage />}
            {(page === "Widget Library" || page === "Alert Box") && (
              <WidgetsPage
                key={page}
                alerts={page === "Alert Box"}
                go={(next, id) => {
                  focus(id)
                  setPage(next)
                }}
              />
            )}
            {(page === "Sources" || page === "Overlay Editor" || page === "Animation Studio") && (
              <Editor
                sources={page === "Sources"}
                key={page}
                focusId={focusId}
                motion={page === "Animation Studio"}
                library={() => setPage("Widget Library")}
              />
            )}
            {page === "Soundboard" && (
              <CollectionPage
                kind="sounds"
                title="Soundboard"
                description="Kelola nama dan sumber audio."
                fields={["source"]}
              />
            )}
            {page === "Simulator" && <SimulatorPage publish={publish} />}
            {!creative &&
              [
                "Scenes",
                "Sources",
                "Audio Mixer",
                "Stream Chat",
                "Event Activity",
                "Media Library",
                "Analytics",
                "Settings",
              ].includes(page) && (
                <OperationalPage
                  page={
                    page as
                      | "Scenes"
                      | "Audio Mixer"
                      | "Stream Chat"
                      | "Event Activity"
                      | "Media Library"
                      | "Analytics"
                      | "Settings"
                  }
                />
              )}
          </main>
        </Suspense>
      </PageBoundary>
    </div>
  )
}

export default App
