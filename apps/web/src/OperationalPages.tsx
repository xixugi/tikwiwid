import { useEffect, useMemo, useState } from "react"
import type { Dispatch, SetStateAction } from "react"
import { Pause, Play, Plus, Search, SkipForward, Trash2, Volume2 } from "lucide-react"
import "./operational.css"

async function loadModuleState(key: string): Promise<any> {
  const response = await fetch("/api/settings")
  if (!response.ok) return undefined
  const result = await response.json()
  const value = result.settings?.[key]
  if (typeof value !== "string") return undefined
  try { return JSON.parse(value) } catch { return undefined }
}

async function saveModuleState(key: string, value: unknown) {
  const currentResponse = await fetch("/api/settings")
  if (!currentResponse.ok) throw new Error("Settings unavailable")
  const current = await currentResponse.json()
  await fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...(current.settings || {}), [key]: JSON.stringify(value) }),
  })
}

function usePersistedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState(initial)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let active = true
    void loadModuleState(key).then((stored) => {
      if (!active) return
      if (stored !== undefined) setValue(stored)
      setLoaded(true)
    })
    return () => { active = false }
  }, [key])
  useEffect(() => {
    if (!loaded) return
    void saveModuleState(key, value)
  }, [key, loaded, value])
  return [value, setValue, loaded]
}

type OperationalPage =
  | "Scenes"
  | "Sources"
  | "Alert Box"
  | "Overlay Editor"
  | "Animation Studio"
  | "Audio Mixer"
  | "Stream Chat"
  | "Event Activity"
  | "Media Library"
  | "Analytics"
  | "Settings"

export function OperationalPage({ page }: { page: OperationalPage }) {
  if (page === "Scenes") return <ScenesPage />
  if (page === "Sources") return <SourcesPage />
  if (page === "Alert Box") return <AlertPage />
  if (page === "Overlay Editor") return <OverlayEditorPage />
  if (page === "Animation Studio") return <AnimationPage />
  if (page === "Audio Mixer") return <MixerPage />
  if (page === "Stream Chat") return <ChatPage />
  if (page === "Event Activity") return <EventsPage />
  if (page === "Media Library") return <MediaPage />
  if (page === "Analytics") return <AnalyticsPage />
  return <SettingsPage />
}

function ScenesPage() {
  const [workspace, setWorkspace] = usePersistedState("studio_local_scenes", {
    scenes: [] as { id: string; name: string; transition?: string; sources?: { id: string; name: string; type: string; visible?: boolean }[] }[],
    selected: "",
  })
  const { scenes, selected } = workspace
  const active = scenes.find((s) => s.id === selected || s.name === selected)
  const [name, setName] = useState("")
  const [search, setSearch] = useState("")

  const filtered = scenes.filter((s) => (typeof s?.name === "string" ? s.name : "").toLowerCase().includes(search.toLowerCase()))

  const addScene = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const next = { id: `scene_${Date.now()}`, name: trimmed, transition: "Fade", sources: [] }
    setWorkspace((current) => ({ scenes: [...current.scenes, next], selected: next.id }))
    setName("")
  }

  return (
    <div className="ops-layout">
      <aside className="ops-list">
        <div className="ops-section-title">Scenes <span>{scenes.length}</span></div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search scenes..." />
        {filtered.length === 0 && <div className="ops-note">{scenes.length === 0 ? "No scenes created. Create your first scene." : "No matching scenes."}</div>}
        {filtered.map((scene) => (
          <button
            type="button"
            key={scene.id}
            className={active?.id === scene.id ? "active" : ""}
            onClick={() => setWorkspace((current) => ({ ...current, selected: scene.id }))}
          >
            {scene.name}
            <small>{scene.sources?.length ?? 0} sources</small>
          </button>
        ))}
        <form onSubmit={addScene}>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Scene name" />
          <button title="Add scene"><Plus size={15} /></button>
        </form>
      </aside>
      <section className="ops-main">
        <div className="ops-section-title">{active ? active.name : "No scene selected"}</div>
        <div className="scene-canvas">
          {!active ? (
            <div className="ops-note">No scenes created. Create your first scene to start building your broadcast.</div>
          ) : (active.sources?.length ?? 0) === 0 ? (
            <div className="ops-note">No sources configured in this scene. Add a source in Studio or Sources.</div>
          ) : (
            active.sources?.filter((s) => s.visible !== false).map((src) => (
              <div key={src.id} className="canvas-source">{src.name} ({src.type})</div>
            ))
          )}
        </div>
      </section>
      <aside className="ops-properties">
        <b>Scene properties</b>
        {!active ? (
          <div className="ops-note">Select or create a scene to edit its properties.</div>
        ) : (
          <>
            <label>Name
              <input
                value={active.name}
                onChange={(event) => {
                  const nextName = event.target.value
                  setWorkspace((current) => ({
                    ...current,
                    scenes: current.scenes.map((item) => item.id === active.id ? { ...item, name: nextName } : item),
                  }))
                }}
              />
            </label>
            <label>Transition
              <select
                value={active.transition || "Fade"}
                onChange={(event) => {
                  const nextTransition = event.target.value
                  setWorkspace((current) => ({
                    ...current,
                    scenes: current.scenes.map((item) => item.id === active.id ? { ...item, transition: nextTransition } : item),
                  }))
                }}
              >
                <option>Fade</option>
                <option>Cut</option>
                <option>Slide</option>
                <option>Wipe</option>
                <option>Zoom</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                const copy = {
                  ...active,
                  id: `scene_${Date.now()}`,
                  name: `${active.name} Copy`,
                  sources: (active.sources || []).map((s) => ({ ...s, id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` })),
                }
                setWorkspace((current) => ({ scenes: [...current.scenes, copy], selected: copy.id }))
              }}
            >
              Duplicate scene
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspace((current) => {
                  const remaining = current.scenes.filter((item) => item.id !== active.id)
                  return { scenes: remaining, selected: remaining[0]?.id || "" }
                })
              }}
            >
              <Trash2 size={14} />Delete scene
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

function SourcesPage() {
  const [workspace, setWorkspace] = usePersistedState("sources", {
    sources: [] as { id: string; name: string; type: string; opacity: number; status?: string }[],
    selected: "",
  })
  const { sources, selected } = workspace
  const [name, setName] = useState("")
  const [type, setType] = useState("image")
  const [search, setSearch] = useState("")
  const normalizedSources = sources.filter((s): s is { id: string; name: string; type: string; opacity: number; status?: string } => !!s && typeof s === "object" && !Array.isArray(s) && typeof s.name === "string")
  const filtered = normalizedSources.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
  const active = normalizedSources.find((s) => s.id === selected) || normalizedSources[0]

  const addSource = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const next = { id: `src_${Date.now()}`, name: trimmed, type, opacity: 100, status: "Unconfigured" }
    setWorkspace((current) => ({ sources: [...current.sources, next], selected: next.id }))
    setName("")
  }

  return (
    <div className="ops-layout sources-layout">
      <aside className="ops-list">
        <div className="ops-section-title">Sources <span>{sources.length}</span></div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sources..." />
        {filtered.length === 0 && <div className="ops-note">{sources.length === 0 ? "No sources configured. Add a source to start building your broadcast." : "No matching sources."}</div>}
        {filtered.map((source) => (
          <button
            type="button"
            key={source.id}
            className={active?.id === source.id ? "active" : ""}
            onClick={() => setWorkspace((current) => ({ ...current, selected: source.id }))}
          >
            {source.name}
            <small>{source.type} · {source.status || "Unconfigured"}</small>
          </button>
        ))}
        <form onSubmit={addSource}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Source name" />
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="camera">Video Capture Device</option>
            <option value="audio">Audio Input Capture</option>
            <option value="screen">Screen Capture</option>
            <option value="image">Image</option>
            <option value="video">Video</option>
            <option value="text">Text</option>
            <option value="browser">Browser Source</option>
            <option value="widget">Widget</option>
          </select>
          <button title="Add source"><Plus size={15} /></button>
        </form>
      </aside>
      <section className="ops-main">
        <div className="ops-section-title">Source preview</div>
        <div className="source-preview">
          <div className="preview-crosshair" />
          <span>{active ? `${active.name} (${active.status || "Unconfigured"})` : "No sources configured"}</span>
        </div>
      </section>
      <aside className="ops-properties">
        <b>Properties</b>
        {!active ? (
          <div className="ops-note">Select or add a source to edit its properties.</div>
        ) : (
          <>
            <label>Name
              <input
                value={active.name}
                onChange={(event) => setWorkspace((current) => ({
                  ...current,
                  sources: current.sources.map((item) => item.id === active.id ? { ...item, name: event.target.value } : item),
                }))}
              />
            </label>
            <label>Type
              <input value={active.type} readOnly />
            </label>
            <label>Opacity
              <input
                type="range"
                min={0}
                max={100}
                value={active.opacity}
                onChange={(event) => setWorkspace((current) => ({
                  ...current,
                  sources: current.sources.map((item) => item.id === active.id ? { ...item, opacity: Number(event.target.value) } : item),
                }))}
              />
            </label>
            <button
              type="button"
              onClick={() => setWorkspace((current) => {
                const remaining = current.sources.filter((item) => item.id !== active.id)
                return { sources: remaining, selected: remaining[0]?.id || "" }
              })}
            >
              <Trash2 size={14} />Delete source
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

function AlertPage() {
  const [config, setConfig] = usePersistedState("alerts", {
    queue: [] as { name: string; type: string; value: string }[],
    paused: false,
    cooldown: 10,
    preset: "Classic Donation",
    entrance: "Fade",
  })
  const { queue, paused, cooldown, preset, entrance } = config
  const setQueue = (queue: typeof config.queue) => setConfig((current) => ({ ...current, queue }))
  const setPaused = (paused: boolean) => setConfig((current) => ({ ...current, paused }))
  const setCooldown = (cooldown: number) => setConfig((current) => ({ ...current, cooldown }))
  return (
    <div className="ops-columns">
      <section className="ops-panel"><div className="ops-section-title">Alert queue <span>{paused ? "Paused" : "Running"}</span></div>
        {queue.map((item, index) => <div className="queue-row" key={`${item.name}-${index}`}><b>{item.type}</b><span>{item.name} {item.value}</span><button onClick={() => setQueue(queue.filter((_, i) => i !== index))}><Trash2 size={14} /></button></div>)}
        <div className="ops-actions"><button onClick={() => setPaused(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}{paused ? "Resume" : "Pause"}</button><button onClick={() => setQueue([])}>Clear queue</button><button onClick={() => setQueue(queue.length ? [...queue.slice(1), queue[0]] : [])}><SkipForward size={14} />Skip</button></div>
      </section>
      <aside className="ops-panel"><div className="ops-section-title">Alert defaults</div><label>Cooldown (seconds)<input type="number" min={0} value={cooldown} onChange={(event) => setCooldown(Number(event.target.value))} /></label><label>Visual preset<select value={preset} onChange={(event) => setConfig((current) => ({ ...current, preset: event.target.value }))}><option>Classic Donation</option><option>Broadcast Lower Third</option><option>Editorial</option></select></label><label>Entrance<select value={entrance} onChange={(event) => setConfig((current) => ({ ...current, entrance: event.target.value }))}><option>Fade</option><option>Slide</option><option>Pop</option></select></label><div className="ops-note">Preview and replay actions are local simulation; live production alerts require platform events.</div></aside>
    </div>
  )
}

function OverlayEditorPage() {
  const [config, setConfig] = usePersistedState("overlay-editor", { canvas: "1920 × 1080", transparent: true, scale: 100, activeLayer: "Alert Box" })
  const { canvas, transparent, scale, activeLayer } = config
  const setCanvas = (canvas: string) => setConfig((current) => ({ ...current, canvas }))
  const setTransparent = (transparent: boolean) => setConfig((current) => ({ ...current, transparent }))
  return (
    <div className="ops-columns overlay-editor">
      <aside className="ops-panel"><div className="ops-section-title">Layers</div>{["Alert Box","Chat Box","Viewer Count","Sponsor Banner"].map((layer, index) => <button type="button" key={layer} className={activeLayer === layer ? "layer-row active" : "layer-row"} onClick={() => setConfig((current) => ({ ...current, activeLayer: layer }))}>{layer}<span>{index + 1}</span></button>)}</aside>
      <section className="ops-panel"><div className="ops-section-title">Canvas <select value={canvas} onChange={(event) => setCanvas(event.target.value)}><option>1920 × 1080</option><option>1280 × 720</option><option>1080 × 1920</option></select></div><div className={transparent ? "editor-canvas transparent" : "editor-canvas"}><div className="editor-widget alert">Alert Box</div><div className="editor-widget chat">Chat Box</div></div></section>
      <aside className="ops-panel"><div className="ops-section-title">Properties</div><label>Resolution<select value={canvas} onChange={(event) => setCanvas(event.target.value)}><option>1920 × 1080</option><option>1280 × 720</option><option>1080 × 1920</option></select></label><label className="check"><input type="checkbox" checked={transparent} onChange={(event) => setTransparent(event.target.checked)} />Transparent background</label><label>Scale<input type="range" value={scale} onChange={(event) => setConfig((current) => ({ ...current, scale: Number(event.target.value) }))} /></label></aside>
    </div>
  )
}

function AnimationPage() {
  const [config, setConfig] = usePersistedState("animation-studio", { keyframe: 1, entrance: "Slide", duration: 500, easing: "Ease out" })
  const { keyframe, entrance, duration, easing } = config
  return (
    <div className="animation-workspace"><section className="ops-panel"><div className="ops-section-title">Animation preview</div><div className={`animation-preview ${entrance.toLowerCase()}`}><div style={{ animationDuration: `${duration}ms` }}>Alert Box</div></div></section><aside className="ops-panel"><div className="ops-section-title">Properties</div><label>Entrance<select value={entrance} onChange={(event) => setConfig((current) => ({ ...current, entrance: event.target.value }))}><option>Fade</option><option>Slide</option><option>Pop</option></select></label><label>Duration<input type="range" min={100} max={2000} value={duration} onChange={(event) => setConfig((current) => ({ ...current, duration: Number(event.target.value) }))} /></label><label>Easing<select value={easing} onChange={(event) => setConfig((current) => ({ ...current, easing: event.target.value }))}><option>Ease out</option><option>Linear</option><option>Ease in out</option></select></label></aside><section className="timeline"><div className="timeline-head"><b>Timeline</b><span>{keyframe}s</span></div><div className="timeline-ruler">{[0,1,2,3,4,5].map((second) => <i key={second}>{second}s</i>)}</div><button type="button" className="timeline-clip" onClick={() => setConfig((current) => ({ ...current, keyframe: current.keyframe === 5 ? 0 : current.keyframe + 1 }))}>Alert — entrance</button></section></div>
  )
}

function MixerPage() {
  const [channels, setChannels] = usePersistedState<[string, number][]>("mixer", [["Microphone",72],["Desktop",58],["Media",45]])
  const [muted, setMuted] = usePersistedState<string[]>("mixer-muted", [])
  return (
    <div className="mixer-page"><div className="ops-section-title">Audio Mixer <span>48 kHz · local controls</span></div><div className="mixer-channels">{channels.map(([name,value],index) => <div className="mixer-channel" key={name}><b>{name}</b><input aria-label={name} type="range" min={0} max={100} value={muted.includes(name) ? 0 : value} onChange={(event) => setChannels((items) => items.map((item,i) => i === index ? [item[0],Number(event.target.value)] : item))} /><output>{muted.includes(name) ? "Muted" : value}</output><button type="button" className={muted.includes(name) ? "active" : ""} title={muted.includes(name) ? `Unmute ${name}` : `Mute ${name}`} onClick={() => setMuted((items) => items.includes(name) ? items.filter((item) => item !== name) : [...items, name])}><Volume2 size={14} /></button></div>)}</div></div>
  )
}

function ChatPage() {
  const [messages,setMessages]=usePersistedState("stream-chat", [])
  const [text,setText]=useState("")
  return <div className="chat-page"><div className="ops-section-title">Stream Chat</div><div className="chat-stream">{messages.length === 0 ? <div className="ops-note">No messages yet. Messages from the live stream will appear here.</div> : messages.map((message,index)=><div key={index}><time>{message.time}</time><b>{message.name}</b><span>{message.text}</span></div>)}</div><form onSubmit={(event)=>{event.preventDefault();if(!text.trim())return;setMessages((items)=>[...items,{time:"now",name:"operator",text:text.trim()}]);setText("")}}><input value={text} onChange={(event)=>setText(event.target.value)} placeholder="Send a local operator message"/><button>Send</button></form></div>
}

function EventsPage() {
  const [filter,setFilter]=useState("All")
  const [search,setSearch]=useState("")
  const [events,setEvents]=useState<Array<[string,string,string,string]>>([])
  const [error,setError]=useState("")
  useEffect(() => {
    fetch("/api/events?limit=100").then(async (response) => {
      if (!response.ok) throw new Error()
      const result = await response.json()
      setEvents(result.events.map((event: any) => [
        new Date(event.timestamp).toLocaleTimeString("id-ID"),
        event.type,
        event.user?.nickname || event.donorName || "—",
        event.message || event.gift?.name || "",
      ] as [string,string,string,string]))
    }).catch(() => setError("Event history unavailable"))
  }, [])
  const filtered=useMemo(()=>events.filter((event)=>
    (filter==="All"||event[1]===filter) &&
    event.join(" ").toLowerCase().includes(search.toLowerCase())
  ),[events,filter,search])
  return <div className="events-page"><div className="ops-section-title">Event Activity</div><div className="event-tools"><label><Search size={14}/><input value={search} onChange={(event)=>setSearch(event.target.value)} placeholder="Search events"/></label><select value={filter} onChange={(event)=>setFilter(event.target.value)}><option>All</option><option>gift</option><option>follow</option><option>chat</option></select></div>{error && <p role="alert">{error}</p>}<div className="event-table"><div><b>Time</b><b>Type</b><b>Actor</b><b>Detail</b></div>{filtered.map((event,index)=><div key={event[0]+index}>{event.map((value)=><span key={value}>{value}</span>)}</div>)}</div></div>
}

function MediaPage() {
  const [items,setItems]=usePersistedState("media-library", [] as {title:string;type:string;status:string;sender:string}[])
  return <div className="media-page"><div className="ops-section-title">Media queue <span>{items.length} items · manual approval</span></div>{items.length === 0 ? <div className="ops-note">No media queued. Upload or approve a media request to start playback.</div> : <div className="media-table"><div><b>Media</b><b>Type</b><b>Sender</b><b>Status</b><b>Actions</b></div>{items.map((item,index)=><div key={`${item.title}-${index}`}><span>{item.title}</span><span>{item.type}</span><span>{item.sender}</span><span>{item.status}</span><span><button onClick={()=>setItems((list)=>list.map((i,n)=>n===index?{...i,status:"Playing"}:i))}>Play</button><button onClick={()=>setItems((list)=>list.filter((_,n)=>n!==index))}>Remove</button></span></div>)}</div>}</div>
}

function AnalyticsPage() {
  const [events,setEvents]=useState<any[]>([])
  const [error,setError]=useState("")
  useEffect(() => {
    fetch("/api/events?limit=500").then(async (response) => {
      if (!response.ok) throw new Error()
      setEvents((await response.json()).events)
    }).catch(() => setError("Event history unavailable"))
  }, [])
  const chatCount = events.filter((event) => event.type === "chat").length
  const giftCount = events.filter((event) => event.type === "gift").reduce((sum,event) => sum + (event.count || 0), 0)
  const donationTotal = events.filter((event) => event.type === "donation").reduce((sum,event) => sum + (event.amount || 0), 0)
  const hourly = Array.from({ length: 12 }, (_, index) => events.filter((event) => new Date(event.timestamp).getHours() % 12 === index).length)
  const max = Math.max(1, ...hourly)
  return <div className="analytics-page"><div className="ops-section-title">Stream analytics <span>Persisted event history</span></div>{error && <p role="alert">{error}</p>}<div className="analytics-grid"><div><small>Peak/concurrent viewers</small><b>Unavailable</b></div><div><small>Chat messages</small><b>{chatCount}</b></div><div><small>Gifts</small><b>{giftCount}</b></div><div><small>Confirmed donations</small><b>Rp{donationTotal.toLocaleString("id-ID")}</b></div></div><section className="analytics-chart"><b>Events by 12-hour hour slot</b><div>{hourly.map((value,index)=><i key={index} style={{height:`${Math.round(value / max * 100)}%`}} title={`${value} events`} />)}</div></section></div>
}

function SettingsPage() {
  const [settings,setSettings]=useState({workspace:"Main",resolution:"1920 × 1080",fps:"60",theme:"dark"})
  const [status,setStatus]=useState("")
  useEffect(() => {
    fetch("/api/settings").then(async (response) => {
      if (!response.ok) throw new Error()
      const result = await response.json()
      setSettings((current) => ({ ...current, ...result.settings }))
    }).catch(() => setStatus("Settings could not be loaded"))
  }, [])
  async function save() {
    const response = await fetch("/api/settings", { method:"PUT", headers:{ "Content-Type":"application/json" }, body:JSON.stringify(settings) })
    setStatus(response.ok ? "Saved" : "Save failed")
  }
  return <div className="settings-page"><div className="ops-section-title">Application settings <button type="button" onClick={save}>Save</button></div><div className="settings-grid"><label>Workspace<input value={settings.workspace} onChange={(event)=>setSettings({...settings,workspace:event.target.value})}/></label><label>Canvas resolution<select value={settings.resolution} onChange={(event)=>setSettings({...settings,resolution:event.target.value})}><option>1920 × 1080</option><option>1280 × 720</option></select></label><label>Frame rate<select value={settings.fps} onChange={(event)=>setSettings({...settings,fps:event.target.value})}><option>30</option><option>60</option></select></label><label>Theme<select value={settings.theme} onChange={(event)=>setSettings({...settings,theme:event.target.value})}><option value="dark">Dark</option><option value="light">Light</option></select></label></div><div className="ops-note" role="status">{status || "Settings are stored on the server."}</div></div>
}
