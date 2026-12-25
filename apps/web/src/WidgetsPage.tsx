import { useEffect, useMemo, useState } from "react"
import {
  Copy,
  ExternalLink,
  Grid2X2,
  List,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
} from "lucide-react"
import { widgetKinds, widgetConfigSchema, type WidgetConfig, type WidgetKind } from "@tikwiwid/shared"

const meta: Record<WidgetKind, { name: string; description: string; category: string }> = {
  alert: { name: "Alert Box", description: "Follower, subscriber, gift and donations", category: "Alerts" },
  chat: { name: "Chat Box", description: "Live platform chat", category: "Engagement" },
  "event-list": { name: "Event List", description: "Chronological stream activity", category: "Engagement" },
  "donation-goal": { name: "Donation Goal", description: "Donation progress", category: "Goals" },
  "follower-goal": { name: "Follower Goal", description: "Follower target", category: "Goals" },
  "subscriber-goal": { name: "Subscriber Goal", description: "Subscriber milestone", category: "Goals" },
  "tip-jar": { name: "Donation Alert", description: "Donation notification", category: "Alerts" },
  "stream-boss": { name: "Stream Boss", description: "Activity-driven boss battle", category: "Interactive" },
  "media-share": { name: "Media Share", description: "Sound and video requests", category: "Media Share" },
  polling: { name: "Polling", description: "Viewer voting", category: "Interactive" },
  "viewer-count": { name: "Viewer Count", description: "Live viewer indicator", category: "Utilities" },
  "sponsor-banner": { name: "Sponsor Banner", description: "Rotating partner identity", category: "Utilities" },
  custom: { name: "Custom Widget", description: "HTML, CSS and JavaScript", category: "Custom Widgets" },
}

const categories = ["All Widgets", "Alerts", "Engagement", "Goals", "Media Share", "Interactive", "Utilities", "Custom Widgets", "My Widgets"]
const donationPresets = ["Classic Donation", "Minimal Typography", "Retro Arcade", "Manga Impact", "Broadcast Lower Third", "Pixel Art", "Editorial", "Custom Brand"]

function headers(key: string) {
  return { "Content-Type": "application/json", "X-Tikwiwid": "dashboard", ...(key ? { Authorization: "Bearer " + key } : {}) }
}

function Thumbnail({ kind }: { kind: WidgetKind }) {
  return (
    <div className={`asset-thumbnail thumbnail-${kind}`} aria-hidden="true">
      {kind === "tip-jar" ? (
        <div className="thumb-donation"><small>DONATION ALERT</small><b>{"{{donor.name}}"}</b><strong>{"{{amount}}"}</strong><span>{"{{message}}"}</span></div>
      ) : kind === "media-share" ? (
        <div className="thumb-media"><i /><div><b>Media Share</b><span>No media queued</span><em /></div></div>
      ) : kind === "chat" ? (
        <div className="thumb-chat"><p><b>Chat Box</b> Waiting for live messages</p></div>
      ) : kind === "polling" ? (
        <div className="thumb-poll"><b>Live Poll</b><i style={{ width: "0%" }} /><i style={{ width: "0%" }} /><i style={{ width: "0%" }} /></div>
      ) : kind.includes("goal") ? (
        <div className="thumb-goal"><small>{meta[kind].name}</small><b>0 / Target</b><i /></div>
      ) : kind === "event-list" ? (
        <div className="thumb-events"><p>Waiting for live events</p></div>
      ) : (
        <div className="thumb-basic"><i /><b>{meta[kind].name}</b><span>Static preview</span></div>
      )}
    </div>
  )
}

export function WidgetsPage() {
  const [configs, setConfigs] = useState<Partial<Record<WidgetKind, WidgetConfig>>>({})
  const [selected, setSelected] = useState<WidgetKind>("alert")
  const [category, setCategory] = useState("All Widgets")
  const [search, setSearch] = useState("")
  const [view, setView] = useState<"grid" | "list">("grid")
  const [key, setKey] = useState("")
  const [token, setToken] = useState("")
  const [requiresKey, setRequiresKey] = useState(false)
  const [notice, setNotice] = useState("")
  const [revision, setRevision] = useState(0)
  const [inspectorTab, setInspectorTab] = useState<"content" | "appearance" | "animation">("content")

  async function unlock(secret: string) {
    const response = await fetch("/api/widgets/source", { method: "POST", headers: headers(secret), body: "{}" })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error)
    setToken(result.token)
  }

  useEffect(() => {
    let alive = true
    fetch("/api/widgets").then(async (response) => {
      const result = await response.json()
      if (!alive) return
      setConfigs(result.widgets)
      setRequiresKey(result.requiresKey)
      if (!result.requiresKey) void unlock("").catch(() => setNotice("Preview access unavailable"))
    }).catch(() => alive && setNotice("Widget configuration could not be loaded"))
    return () => { alive = false }
  }, [])

  const filtered = useMemo(() => widgetKinds.filter((kind) => {
    const matchesCategory = category === "All Widgets" || category === "My Widgets" || meta[kind].category === category
    const query = `${meta[kind].name} ${meta[kind].description}`.toLowerCase()
    return matchesCategory && query.includes(search.toLowerCase())
  }), [category, search])

  const config = configs[selected]
  const overlayOrigin = import.meta.env.VITE_OVERLAY_ORIGIN || "http://127.0.0.1:5174"
  const previewUrl = useMemo(() => {
    const url = new URL("/overlay/", overlayOrigin)
    url.search = new URLSearchParams({
      widget: selected,
      token,
      preview: "1",
      accent: config?.accent || "#36cfa0",
      fontSize: String(config?.fontSize || 22),
      durationMs: String(config?.durationMs || 5000),
      preset: config?.preset || "",
      background: config?.background || "",
      textColor: config?.textColor || "",
      radius: String(config?.radius ?? ""),
      padding: String(config?.padding ?? ""),
      entrance: config?.entrance || "fade",
      exit: config?.exit || "fade",
    }).toString()
    return url.href
  }, [selected, token, overlayOrigin, config])

  async function save() {
    if (!config || !widgetConfigSchema.safeParse(config).success) return setNotice("Check widget configuration")
    const response = await fetch(`/api/widgets/${selected}`, { method: "PUT", headers: headers(key), body: JSON.stringify(config) })
    setNotice(response.ok ? "Saved" : "Save failed")
  }

  async function copy() {
    if (!token) return
    const url = new URL(previewUrl)
    for (const parameter of ["preview", "accent", "fontSize", "durationMs", "preset", "background", "textColor", "radius", "padding", "entrance", "exit"]) url.searchParams.delete(parameter)
    try { await navigator.clipboard.writeText(url.href); setNotice("Browser Source URL copied") }
    catch { setNotice(url.href) }
  }

  function update(patch: Partial<WidgetConfig>) {
    if (!config) return
    setConfigs((current) => ({ ...current, [selected]: { ...config, ...patch } }))
  }

  return (
    <section className="asset-library">
      <header className="asset-library-header">
        <div><p>Widget Library</p><h1>Broadcast widgets</h1></div>
        <div className="asset-actions"><button type="button" onClick={copy}><Copy size={15} />Copy source URL</button><button type="button" onClick={save} className="primary"><Save size={15} />Save</button></div>
      </header>

      {requiresKey && <form className="asset-unlock" onSubmit={(event) => { event.preventDefault(); void unlock(key).catch(() => setNotice("API key invalid")) }}><input type="password" value={key} onChange={(event) => setKey(event.target.value)} placeholder="API key" /><button>Unlock preview</button></form>}

      <div className="asset-browser">
        <aside className="asset-categories">
          <b>Collections</b>
          {categories.map((item) => <button type="button" key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}<span>{item === "All Widgets" ? widgetKinds.length : ""}</span></button>)}
        </aside>

        <div className="asset-content">
          <div className="asset-toolbar">
            <label className="asset-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search widgets" /></label>
            <div className="view-toggle"><button type="button" className={view === "grid" ? "active" : ""} onClick={() => setView("grid")} title="Grid view"><Grid2X2 size={15} /></button><button type="button" className={view === "list" ? "active" : ""} onClick={() => setView("list")} title="List view"><List size={15} /></button></div>
          </div>
          <div className={`asset-grid ${view}`}>
            {filtered.map((kind) => (
              <button type="button" key={kind} className={`asset-card${selected === kind ? " selected" : ""}`} onClick={() => setSelected(kind)}>
                <Thumbnail kind={kind} />
                <div className="asset-card-meta"><div><b>{meta[kind].name}</b><span>{meta[kind].category}</span></div><small>{configs[kind]?.enabled ? "Active" : "Inactive"}</small></div>
              </button>
            ))}
          </div>
        </div>

        {config && (
          <aside className="asset-inspector">
            <div className="inspector-title"><div><span>{meta[selected].category}</span><h2>{meta[selected].name}</h2></div><label className="active-toggle"><input type="checkbox" checked={config.enabled} onChange={(event) => update({ enabled: event.target.checked })} /><i />Active</label></div>
            <div className="asset-preview-toolbar"><span><i />Browser Source preview</span><button type="button" onClick={() => setRevision((value) => value + 1)} title="Reload preview"><RefreshCw size={14} /></button></div>
            {token ? <iframe key={revision} title={`Preview ${meta[selected].name}`} src={previewUrl} /> : <div className="asset-preview-empty"><SlidersHorizontal /><span>Preview requires local widget access.</span></div>}
            <div className="inspector-tabs">
              <button type="button" className={inspectorTab === "content" ? "active" : ""} onClick={() => setInspectorTab("content")}>Content</button>
              <button type="button" className={inspectorTab === "appearance" ? "active" : ""} onClick={() => setInspectorTab("appearance")}>Appearance</button>
              <button type="button" className={inspectorTab === "animation" ? "active" : ""} onClick={() => setInspectorTab("animation")}>Animation</button>
            </div>
            <div className="inspector-fields">
              {inspectorTab === "content" && (selected === "tip-jar" || selected === "alert") && <label>Preset<select value={config.preset || donationPresets[0]} onChange={(event) => update({ preset: event.target.value })}>{donationPresets.map((preset) => <option key={preset}>{preset}</option>)}</select></label>}
              {inspectorTab === "content" && selected === "media-share" && (
                <>
                  <label>Media type<select value={config.mediaType || "video"} onChange={(event) => update({ mediaType: event.target.value as "audio" | "video" })}><option value="video">Video</option><option value="audio">Audio</option></select></label>
                  <label>Media URL<input type="url" value={config.mediaUrl || ""} onChange={(event) => update({ mediaUrl: event.target.value || undefined })} placeholder="https://…" /></label>
                </>
              )}
              {inspectorTab === "appearance" && (
                <>
                  <label>Text size <output>{config.fontSize}px</output><input type="range" min={12} max={64} value={config.fontSize} onChange={(event) => update({ fontSize: Number(event.target.value) })} /></label>
                  <label>Accent <input type="color" value={config.accent} onChange={(event) => update({ accent: event.target.value })} /></label>
                  <label>Background <input type="color" value={config.background || "#17181b"} onChange={(event) => update({ background: event.target.value })} /></label>
                  <label>Text color <input type="color" value={config.textColor || "#edeef0"} onChange={(event) => update({ textColor: event.target.value })} /></label>
                  <label>Corner radius <output>{config.radius ?? 8}px</output><input type="range" min={0} max={32} value={config.radius ?? 8} onChange={(event) => update({ radius: Number(event.target.value) })} /></label>
                  <label>Padding <output>{config.padding ?? 12}px</output><input type="range" min={0} max={48} value={config.padding ?? 12} onChange={(event) => update({ padding: Number(event.target.value) })} /></label>
                </>
              )}
              {inspectorTab === "animation" && (
                <>
                  <label>Entrance<select value={config.entrance || "fade"} onChange={(event) => update({ entrance: event.target.value as "fade" | "slide" | "pop" })}><option value="fade">Fade</option><option value="slide">Slide</option><option value="pop">Pop</option></select></label>
                  <label>Exit<select value={config.exit || "fade"} onChange={(event) => update({ exit: event.target.value as "fade" | "slide" })}><option value="fade">Fade</option><option value="slide">Slide</option></select></label>
                  {selected === "alert" && <label>Duration <span>{config.durationMs / 1000}s</span><input type="range" min={1000} max={60000} step={500} value={config.durationMs} onChange={(event) => update({ durationMs: Number(event.target.value) })} /></label>}
                </>
              )}
              {inspectorTab === "content" && selected !== "tip-jar" && selected !== "alert" && selected !== "media-share" && <p className="inspector-empty">No content controls for this widget in the current preset.</p>}
            </div>
            <div className="inspector-footer"><button type="button" onClick={copy}><Copy size={14} />Copy URL</button>{token && <a href={previewUrl} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open preview</a>}<small>{notice}</small></div>
          </aside>
        )}
      </div>
    </section>
  )
}
