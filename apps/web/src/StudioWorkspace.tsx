import {
  AlignCenter,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleStop,
  Expand,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  Mic2,
  Monitor,
  Radio,
  Redo2,
  Settings2,
  Undo2,
  Volume2,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import type { WidgetKind } from "@tikwiwid/shared"
import { WidgetRenderer } from "./WidgetRenderer"
import "./widget-renderer.css"
import "./studio.css"

type LocalSource = {
  id: string
  name: string
  type: "text" | "shape" | "image" | "video" | "widget" | "overlay"
  text?: string
  mediaUrl?: string
  fontSize?: number
  color?: string
  fontFamily?: string
  widgetKind?: string
  overlayId?: string
  x: number
  y: number
  width: number
  height: number
  rotation?: number
  opacity?: number
  visible: boolean
  locked?: boolean
  logicalWidth?: number
  logicalHeight?: number
}
type LocalScene = { id: string; name: string; sources: LocalSource[] }

type SourceDefinition = {
  id: string
  name: string
  description: string
  category: "All" | "Standard" | "Alerts" | "Goals" | "Media" | "Widgets" | "Utility"
  kind?: "text" | "shape" | "image" | "video" | "widget"
  widgetKind?: string
  available: boolean
  reason?: string
}

const sourceRegistry: SourceDefinition[] = [
  { id:"text", name:"Text", description:"Typography and dynamic text", category:"Standard", kind:"text", available:true },
  { id:"shape", name:"Shape", description:"Rectangle or graphic element", category:"Standard", kind:"shape", available:true },
  { id:"image", name:"Image", description:"Media Library image", category:"Standard", kind:"image", available:true },
  { id:"video", name:"Video", description:"Media Library video", category:"Standard", kind:"video", available:true },
  { id:"alert", name:"Alert Box", description:"Configured alert widget", category:"Alerts", kind:"widget", widgetKind:"alert", available:true },
  { id:"tip-jar", name:"Donation Alert", description:"Configured donation alert", category:"Alerts", kind:"widget", widgetKind:"tip-jar", available:true },
  { id:"chat", name:"Chat Box", description:"Configured chat widget", category:"Alerts", kind:"widget", widgetKind:"chat", available:true },
  { id:"donation-goal", name:"Donation Goal", description:"Donation progress widget", category:"Goals", kind:"widget", widgetKind:"donation-goal", available:true },
  { id:"media-share", name:"Media Share", description:"Sound and video requests", category:"Media", kind:"widget", widgetKind:"media-share", available:true },
  { id:"viewer-count", name:"Viewer Count", description:"Audience counter", category:"Utility", kind:"widget", widgetKind:"viewer-count", available:true },
]

type MixerChannelState = {
  id: "microphone" | "desktop"
  gain: number
  muted: boolean
  solo: boolean
}

export function StudioWorkspace() {
  const [selectedSource, setSelectedSource] = useState("camera")
  const [studioMode, setStudioMode] = useState(false)
  const [safeArea, setSafeArea] = useState(false)
  const [leftCollapsed, setLeftCollapsed] = useState(false)
  const [rightCollapsed, setRightCollapsed] = useState(false)
  const [mixerChannels, setMixerChannels] = useState<MixerChannelState[]>([
    { id: "microphone", gain: 0, muted: false, solo: false },
    { id: "desktop", gain: 0, muted: false, solo: false },
  ])
  const [masterGain, setMasterGain] = useState(100)
  const [masterBeforeMute, setMasterBeforeMute] = useState(100)
  const [mixerLoaded, setMixerLoaded] = useState(false)

  useEffect(() => {
    fetch("/api/settings").then(async (response) => {
      if (!response.ok) return
      const result = await response.json()
      const raw = result.settings?.studio_mixer
      if (typeof raw === "string") {
        try {
          const stored = JSON.parse(raw) as { channels?: MixerChannelState[]; master?: number }
          if (Array.isArray(stored.channels)) setMixerChannels(stored.channels)
          if (typeof stored.master === "number") setMasterGain(stored.master)
        } catch {
          // Keep defaults when persisted mixer state is invalid.
        }
      }
      setMixerLoaded(true)
    }).catch(() => setMixerLoaded(true))
  }, [])

  useEffect(() => {
    if (!mixerLoaded) return
    fetch("/api/settings").then(async (response) => {
      if (!response.ok) return
      const result = await response.json()
      fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(result.settings || {}),
          studio_mixer: JSON.stringify({ channels: mixerChannels, master: masterGain }),
        }),
      }).catch(() => undefined)
    }).catch(() => undefined)
  }, [mixerChannels, masterGain, mixerLoaded])

  const updateMixerChannel = (id: MixerChannelState["id"], patch: Partial<MixerChannelState>) => {
    setMixerChannels((channels) => channels.map((channel) => channel.id === id ? { ...channel, ...patch } : channel))
  }
  const hasSolo = mixerChannels.some((channel) => channel.solo)
  const channelAudible = (channel: MixerChannelState) =>
    !channel.muted && (!hasSolo || channel.solo)
  const [obsConnected, setObsConnected] = useState(false)
  const [obsReady, setObsReady] = useState(false)
  const [obsScenes, setObsScenes] = useState<string[]>([])
  const [obsSources, setObsSources] = useState<Array<{ sceneItemId: number; sourceName: string; visible: boolean }>>([])
  const [activeObsScene, setActiveObsScene] = useState("")
  const [obsError, setObsError] = useState("")
  const [transition, setTransition] = useState("Fade")
  const [transitionNotice, setTransitionNotice] = useState("")
  const [health, setHealth] = useState<{ streaming: boolean | null; recording: boolean | null; statsAvailable: boolean }>({ streaming: null, recording: null, statsAvailable: false })
  const [operatingMode, setOperatingMode] = useState<"local" | "obs">("local")
  const [localScenes, setLocalScenes] = useState<LocalScene[]>([])
  const [selectedLocalScene, setSelectedLocalScene] = useState("")
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false)
  const [rightTab, setRightTab] = useState<"chat" | "events" | "properties">("properties")
  const [sourceCategory, setSourceCategory] = useState("All")
  const [sourceSearch, setSourceSearch] = useState("")
  const [selectedRegistrySource, setSelectedRegistrySource] = useState<SourceDefinition>(sourceRegistry[0])
  const [widgetInstances, setWidgetInstances] = useState<Array<{ id:string; kind:string; name:string; config:unknown }>>([])
  const undoStack = useRef<LocalScene[][]>([])
  const redoStack = useRef<LocalScene[][]>([])
  const copiedSource = useRef<LocalSource | undefined>(undefined)

  const updateLocalScenes = (updater: (current: LocalScene[]) => LocalScene[]) => {
    setLocalScenes((current) => {
      undoStack.current = [...undoStack.current.slice(-49), current]
      redoStack.current = []
      return updater(current)
    })
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (["INPUT","TEXTAREA","SELECT"].includes(target?.tagName)) return
      const scene = localScenes.find((item) => item.id === selectedLocalScene)
      if (event.key === "Escape") { setSelectedSource(""); return }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault()
        if (scene?.sources[0]) setSelectedSource(scene.sources[0].id)
        return
      }
      const source = scene?.sources.find((item) => item.id === selectedSource)
      if (!source) return
      const step = event.shiftKey ? 10 : 1
      if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) {
        event.preventDefault()
        const dx = step / 1920 * 100
        const dy = step / 1080 * 100
        const patch = event.key === "ArrowLeft" ? { x: source.x - dx }
          : event.key === "ArrowRight" ? { x: source.x + dx }
          : event.key === "ArrowUp" ? { y: source.y - dy }
          : { y: source.y + dy }
        updateLocalScenes((current) => current.map((item) => item.id === selectedLocalScene ? { ...item, sources:item.sources.map((candidate)=>candidate.id===source.id?{...candidate,...patch}:candidate)} : item))
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        updateLocalScenes((current) => current.map((item) => item.id === selectedLocalScene ? { ...item, sources:item.sources.filter((candidate)=>candidate.id!==source.id)} : item))
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        event.preventDefault()
        updateLocalScenes((current) => current.map((item) => item.id === selectedLocalScene ? { ...item, sources:[...item.sources,{...source,id:crypto.randomUUID(),name:source.name+" copy",x:source.x+1,y:source.y+1}] } : item))
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
        copiedSource.current = source
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v" && copiedSource.current) {
        event.preventDefault()
        const copy = { ...copiedSource.current, id:crypto.randomUUID(), name:copiedSource.current.name+" copy",x:copiedSource.current.x+1,y:copiedSource.current.y+1 }
        updateLocalScenes((current) => current.map((item) => item.id === selectedLocalScene ? { ...item, sources:[...item.sources,copy] } : item))
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        if (event.shiftKey) {
          const next = redoStack.current.pop()
          if (next) { undoStack.current.push(localScenes); setLocalScenes(next) }
        } else {
          const prev = undoStack.current.pop()
          if (prev) { redoStack.current.push(localScenes); setLocalScenes(prev) }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [localScenes, selectedLocalScene, selectedSource])

  useEffect(() => {
    fetch("/api/widget-instances").then(async (response) => {
      if (!response.ok) return
      const result = await response.json()
      if (Array.isArray(result.instances)) setWidgetInstances(result.instances)
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!sourcePickerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSourcePickerOpen(false)
      if (event.key === "Enter" && selectedRegistrySource.available && (event.target as HTMLElement)?.tagName !== "INPUT") {
        if (selectedRegistrySource.kind) addLocalSource(selectedRegistrySource.kind, selectedRegistrySource.widgetKind)
        setSourcePickerOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [sourcePickerOpen, selectedRegistrySource])

  useEffect(() => {
    let active = true
    fetch("/api/settings").then(async (response) => {
      if (!response.ok) return
      const result = await response.json()
      const raw = result.settings?.studio_local_state
      if (!active || typeof raw !== "string") return
      try {
        const state = JSON.parse(raw) as { scenes?: LocalScene[]; selectedScene?: string }
        if (Array.isArray(state.scenes)) setLocalScenes(state.scenes)
        if (typeof state.selectedScene === "string") setSelectedLocalScene(state.selectedScene)
      } catch {
        // Keep an empty local workspace when persisted state is invalid.
      }
    }).catch(() => undefined)
    return () => { active = false }
  }, [])

  useEffect(() => {
    fetch("/api/settings").then(async (response) => {
      if (!response.ok) return
      const result = await response.json()
      fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(result.settings || {}),
          studio_local_state: JSON.stringify({ scenes: localScenes, selectedScene: selectedLocalScene }),
        }),
      }).catch(() => undefined)
    }).catch(() => undefined)
  }, [localScenes, selectedLocalScene])

  const createLocalScene = () => {
    const id = crypto.randomUUID()
    const scene = { id, name: `Scene ${localScenes.length + 1}`, sources: [] }
    setLocalScenes((current) => [...current, scene])
    setSelectedLocalScene(id)
  }

  const addLocalSource = (type: LocalSource["type"] = "text", widgetKind?: string) => {
    if (!selectedLocalScene) return
    const id = crypto.randomUUID()
    setLocalScenes((current) => current.map((scene) => scene.id === selectedLocalScene ? {
      ...scene,
      sources: [...scene.sources, {
        id,
        name: type === "text" ? "Text" : type === "widget" ? `${widgetKind || "Widget"} source` : "Overlay",
        type,
        text: type === "text" ? "LIVE STREAM" : undefined,
        fontSize: type === "text" ? 32 : undefined,
        color: type === "text" ? "#ffffff" : undefined,
        fontFamily: type === "text" ? "Inter" : undefined,
        widgetKind,
        x: 12,
        y: 12,
        width: type === "widget" ? 35 : 28,
        height: type === "widget" ? 24 : 12,
        rotation: 0,
        opacity: 100,
        visible: true,
        locked: false,
        logicalWidth: type === "widget" ? 672 : 538,
        logicalHeight: type === "widget" ? 259 : 130,
      }],
    } : scene))
    setSelectedSource(id)
    setRightTab("properties")
    setSourcePickerOpen(false)
  }

  useEffect(() => {
    let stopped = false
    const refresh = async () => {
      try {
        const statusResponse = await fetch("/api/obs/status")
        if (!statusResponse.ok) throw new Error()
        const statusResult = await statusResponse.json()
        const connected = statusResult.status?.state === "connected"
        setObsConnected(connected)
        setObsReady(Boolean(statusResult.status?.controlsConfigured))
        setHealth({
          streaming: typeof statusResult.status?.streaming === "boolean" ? statusResult.status.streaming : null,
          recording: typeof statusResult.status?.recording === "boolean" ? statusResult.status.recording : null,
          statsAvailable: Boolean(statusResult.status?.statsAvailable),
        })
        if (!connected) {
          setObsScenes([])
          setObsSources([])
          setActiveObsScene("")
          setObsError("OBS is not connected")
          return
        }
        const sceneResponse = await fetch("/api/obs/scenes")
        if (!sceneResponse.ok) throw new Error("OBS scene list unavailable")
        const sceneResult = await sceneResponse.json()
        if (stopped) return
        setObsScenes(sceneResult.scenes || [])
        setActiveObsScene(sceneResult.activeScene || "")
        setObsError("")
        if (sceneResult.activeScene) {
          const sourceResponse = await fetch(`/api/obs/sources?sceneName=${encodeURIComponent(sceneResult.activeScene)}`)
          if (!sourceResponse.ok) throw new Error("OBS source list unavailable")
          const sourceResult = await sourceResponse.json()
          setObsSources(sourceResult.sources || [])
        }
      } catch (error) {
        if (!stopped) setObsError(error instanceof Error ? error.message : "OBS unavailable")
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [])

  const executeTransition = async () => {
    setTransitionNotice("")
    const response = await fetch("/api/obs/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "transition", transitionName: transition }),
    })
    if (!response.ok) {
      setTransitionNotice(obsConnected ? "OBS transition action unavailable" : "Connect OBS first")
      return
    }
    setTransitionNotice("Transition executed")
  }

  useEffect(() => {
    if (!obsConnected) {
      setObsConnected(false)
      setObsReady(false)
    }
  }, [obsConnected])

  const switchObsScene = async (sceneName: string) => {
    const response = await fetch("/api/obs/action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "switchScene", sceneName }),
    })
    if (!response.ok) {
      setObsError("OBS scene switch failed")
      return
    }
    setActiveObsScene(sceneName)
  }

  return (
    <div className="studio-workspace">
      <header className="studio-toolbar">
        <div className="studio-toolbar-left">
          <div className="app-mark">T</div>
          <button className="toolbar-select" type="button">Workspace: Main <ChevronDown size={14} /></button>
          <button className="toolbar-select" type="button" onClick={() => setOperatingMode((mode) => mode === "local" ? "obs" : "local")}>{operatingMode === "local" ? "Local Studio" : "OBS"} <ChevronDown size={14} /></button>
          <span className={`connection-state ${obsConnected ? "online" : ""}`}><i /> {obsConnected ? "OBS connected" : "OBS disconnected"}</span>
        </div>
        <div className="studio-toolbar-center">
          <span className="technical">1920 × 1080</span>
          <span className="technical">{operatingMode === "local" ? "Local" : "OBS"}</span>
        </div>
        <div className="studio-toolbar-actions">
          <button type="button" className="toolbar-icon" title="Undo (no backend history)" disabled><Undo2 size={16} /></button>
          <button type="button" className="toolbar-icon" title="Redo (no backend history)" disabled><Redo2 size={16} /></button>
          <button type="button" className="record-button" disabled={!obsConnected || !obsReady} title={!obsConnected ? "Connect OBS to control recording" : "Requires configured OBS API key"}><CircleStop size={15} />Record</button>
          <button type="button" className="live-button" disabled={!obsConnected || !obsReady} title={!obsConnected ? "Connect OBS to control streaming" : "Requires configured OBS API key"}><Radio size={15} />Go Live</button>
        </div>
      </header>
      {sourcePickerOpen && (
        <div className="source-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSourcePickerOpen(false) }}>
          <div className="source-library-dialog" role="dialog" aria-modal="true" aria-label="Add source">
            <div className="source-picker-heading"><div><span>Source Library</span><b>Add source</b></div><button type="button" onClick={() => setSourcePickerOpen(false)}>Close</button></div>
            <div className="source-library-body">
              <aside className="source-categories">{["All","Standard","Alerts","Goals","Media","Widgets","Utility"].map((category) => <button type="button" key={category} className={sourceCategory === category ? "active" : ""} onClick={() => setSourceCategory(category)}>{category}</button>)}</aside>
              <div className="source-results">
                <label className="source-search"><input value={sourceSearch} onChange={(event) => setSourceSearch(event.target.value)} placeholder="Search sources" /></label>
                <div className="source-result-list">
                  {sourceRegistry.filter((source) => (sourceCategory === "All" || source.category === sourceCategory) && `${source.name} ${source.description} ${source.category}`.toLowerCase().includes(sourceSearch.toLowerCase())).map((source) => (
                    <button type="button" key={source.id} className={selectedRegistrySource.id === source.id ? "active" : ""} onClick={() => setSelectedRegistrySource(source)}>
                      <b>{source.name}</b><span>{source.description}</span><small>{source.available ? "Available" : "Unavailable"}</small>
                    </button>
                  ))}
                </div>
              </div>
              <aside className="source-preview">
                <div className="source-preview-heading"><span>{selectedRegistrySource.category}</span><b>{selectedRegistrySource.name}</b></div>
                {selectedRegistrySource.available ? (
                  <>
                    {selectedRegistrySource.kind === "widget" ? <div className="source-preview-render"><WidgetRenderer kind={(selectedRegistrySource.widgetKind || "alert") as WidgetKind} mode="editor" /></div> : <div className="source-preview-render"><b>{selectedRegistrySource.name}</b><span>Configured preview</span></div>}
                    {selectedRegistrySource.kind === "widget" && <label>Existing instance<select>{widgetInstances.filter((instance) => instance.kind === selectedRegistrySource.widgetKind).map((instance) => <option key={instance.id} value={instance.id}>{instance.name}</option>)}</select></label>}
                    <button type="button" className="source-add" onClick={() => {
                      if (selectedRegistrySource.kind) addLocalSource(selectedRegistrySource.kind, selectedRegistrySource.widgetKind)
                      setSourcePickerOpen(false)
                    }}>Add to Scene</button>
                  </>
                ) : <div className="source-unavailable"><b>Unavailable</b><span>{selectedRegistrySource.reason}</span></div>}
              </aside>
            </div>
            <footer className="source-library-footer">
              <span>{selectedRegistrySource.available ? selectedRegistrySource.name : "Select an available source"}</span>
              <div>
                <button type="button" onClick={() => setSourcePickerOpen(false)}>Cancel</button>
                <button type="button" className="source-add" disabled={!selectedRegistrySource.available} onClick={() => {
                  if (selectedRegistrySource.kind) addLocalSource(selectedRegistrySource.kind, selectedRegistrySource.widgetKind)
                  setSourcePickerOpen(false)
                }}>Add to Scene</button>
              </div>
            </footer>
          </div>
        </div>
      )}
      <div className="studio-panels">
        {!leftCollapsed && (
          <aside className="scene-dock">
            <div className="dock-heading"><b>Scenes</b><button type="button" title="Collapse scenes" onClick={() => setLeftCollapsed(true)}><ChevronLeft size={16} /></button></div>
            <div className="scene-list">
              {operatingMode === "obs" ? (
                <>
                  {(obsConnected ? obsScenes : []).map((item) => (
                    <button type="button" key={item} className={activeObsScene === item ? "scene-row active" : "scene-row"} onClick={() => void switchObsScene(item)}>
                      <Monitor size={15} /><span>{item}</span><small>OBS</small>
                    </button>
                  ))}
                  {!obsConnected && <div className="studio-empty-list">OBS scenes unavailable</div>}
                </>
              ) : (
                <>
                  {localScenes.map((scene) => (
                    <button type="button" key={scene.id} className={selectedLocalScene === scene.id ? "scene-row active" : "scene-row"} onClick={() => setSelectedLocalScene(scene.id)}>
                      <Monitor size={15} /><span>{scene.name}</span><small>{scene.sources.length}</small>
                    </button>
                  ))}
                  {localScenes.length === 0 && <div className="studio-empty-list">No local scenes</div>}
                  <button type="button" className="scene-create" onClick={createLocalScene}>Create scene</button>
                </>
              )}
            </div>
            <div className="dock-heading sources-heading"><b>Sources</b><button type="button" title="Source settings"><Settings2 size={15} /></button></div>
            <div className="source-list">
              {operatingMode === "obs" ? (
                <>
                  {(obsConnected ? obsSources : []).map((item) => (
                    <div role="button" tabIndex={0} key={item.sceneItemId} className={selectedSource === item.sourceName ? "source-row active" : "source-row"} onClick={() => setSelectedSource(item.sourceName)}>
                      <GripVertical size={14} className="drag" />
                      <button type="button" className="source-icon" title={item.visible ? "Visible in OBS" : "Hidden in OBS"} onClick={(event) => event.stopPropagation()}>{item.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                      <span><b>{item.sourceName}</b><small>OBS source</small></span>
                      <button type="button" className="source-lock" title="OBS source" onClick={(event) => event.stopPropagation()}><Lock size={14} /></button>
                    </div>
                  ))}
                  {!obsConnected && <div className="studio-empty-list">Connect OBS to list sources</div>}
                </>
              ) : (
                <>
                  {(localScenes.find((scene) => scene.id === selectedLocalScene)?.sources || []).map((source) => (
                    <div role="button" tabIndex={0} key={source.id} className={selectedSource === source.id ? "source-row active" : "source-row"} onClick={() => setSelectedSource(source.id)}>
                      <GripVertical size={14} className="drag" />
                      <span><b>{source.name}</b><small>{source.type}</small></span>
                    </div>
                  ))}
                  {selectedLocalScene && <button type="button" className="scene-create" onClick={() => setSourcePickerOpen(true)}>Add source</button>}
                </>
              )}
            </div>
          </aside>
        )}

        <main className="canvas-area">
          {leftCollapsed && <button type="button" className="dock-expand left" onClick={() => setLeftCollapsed(false)} title="Expand scenes"><ChevronRight size={16} /></button>}
          <div className="canvas-toolbar">
            <div>
              <button type="button" className={studioMode ? "canvas-tool active" : "canvas-tool"} onClick={() => setStudioMode((value) => !value)}>Studio Mode</button>
              <button type="button" className={safeArea ? "canvas-tool active" : "canvas-tool"} onClick={() => setSafeArea((value) => !value)}>Safe area</button>
            </div>
            <div className="canvas-resolution"><span>1920 × 1080</span><button type="button">50%</button></div>
          </div>
          {studioMode ? (
            <div className="studio-monitors">
              <section><header>Preview</header><PreviewCanvas safeArea={safeArea} connected={obsConnected} error={obsError} mode={operatingMode} localScene={localScenes.find((scene) => scene.id === selectedLocalScene)} onCreateScene={createLocalScene} selectedSource={selectedSource} onSourceSelect={setSelectedSource} onSourceChange={(id, patch) => setLocalScenes((current) => current.map((scene) => scene.id === selectedLocalScene ? { ...scene, sources: scene.sources.map((source) => source.id === id ? { ...source, ...patch } : source) } : scene))} /></section>
              <section><header>Program</header><PreviewCanvas safeArea={safeArea} connected={obsConnected} error={obsError} mode={operatingMode} localScene={localScenes.find((scene) => scene.id === selectedLocalScene)} onCreateScene={createLocalScene} selectedSource={selectedSource} onSourceSelect={setSelectedSource} onSourceChange={(id, patch) => setLocalScenes((current) => current.map((scene) => scene.id === selectedLocalScene ? { ...scene, sources: scene.sources.map((source) => source.id === id ? { ...source, ...patch } : source) } : scene))} /></section>
            </div>
          ) : <PreviewCanvas safeArea={safeArea} connected={obsConnected} error={obsError} mode={operatingMode} localScene={localScenes.find((scene) => scene.id === selectedLocalScene)} onCreateScene={createLocalScene} selectedSource={selectedSource} onSourceSelect={setSelectedSource} onSourceChange={(id, patch) => setLocalScenes((current) => current.map((scene) => scene.id === selectedLocalScene ? { ...scene, sources: scene.sources.map((source) => source.id === id ? { ...source, ...patch } : source) } : scene))} />}
          <div className="canvas-footer">
            <div><button type="button" title="Fullscreen preview" onClick={() => document.querySelector(".canvas-area")?.requestFullscreen()}><Expand size={15} /></button><button type="button" title="Preview fitted automatically" disabled><AlignCenter size={15} /></button></div>
            <span>Canvas 1920 × 1080</span>
          </div>
        </main>

        {!rightCollapsed && (
          <aside className="inspector-dock">
            <div className="inspector-tabs">
              <button type="button" className={rightTab === "chat" ? "active" : ""} onClick={() => setRightTab("chat")}>Chat</button>
              <button type="button" className={rightTab === "events" ? "active" : ""} onClick={() => setRightTab("events")}>Events</button>
              <button type="button" className={rightTab === "properties" ? "active" : ""} onClick={() => setRightTab("properties")}>Properties</button>
              <button type="button" className="collapse" title="Collapse inspector" onClick={() => setRightCollapsed(true)}><ChevronRight size={16} /></button>
            </div>
            {rightTab === "chat" && <div className="context-empty"><b>No platform chat</b><span>Connect an authorized platform in Koneksi to receive live chat.</span></div>}
            {rightTab === "events" && <div className="events-panel"><div className="context-empty compact"><b>No activity</b><span>Supported events will appear here.</span></div></div>}
            {rightTab === "properties" && (
              <LocalProperties
                source={localScenes.find((scene) => scene.id === selectedLocalScene)?.sources.find((source) => source.id === selectedSource)}
                onChange={(patch) => {
                  setLocalScenes((current) => current.map((scene) => scene.id === selectedLocalScene ? {
                    ...scene,
                    sources: scene.sources.map((source) => source.id === selectedSource ? { ...source, ...patch } : source),
                  } : scene))
                }}
              />
            )}
          </aside>
        )}
        {rightCollapsed && <button type="button" className="dock-expand right" onClick={() => setRightCollapsed(false)} title="Expand inspector"><ChevronLeft size={16} /></button>}
      </div>

      <section className="mixer-dock">
        <div className="studio-audio-mixer">
          <div className="mixer-heading"><b>Audio Mixer</b><span>Configured local channels</span></div>
          <div className="mixer-rows">
            {mixerChannels.map((channel) => (
              <StudioMixerRow
                key={channel.id}
                name={channel.id === "microphone" ? "Microphone" : "Desktop Audio"}
                icon={channel.id === "microphone" ? <Mic2 size={14} /> : <Volume2 size={14} />}
                value={channel.gain}
                muted={channel.muted}
                solo={channel.solo}
                audible={channelAudible(channel)}
                onGain={(gain) => updateMixerChannel(channel.id, { gain })}
                onMute={() => updateMixerChannel(channel.id, { muted: !channel.muted })}
                onSolo={() => updateMixerChannel(channel.id, { solo: !channel.solo })}
              />
            ))}
            <StudioMixerRow
              name="Master"
              icon={<Volume2 size={14} />}
              value={masterGain}
              muted={masterGain === 0}
              solo={false}
              audible={masterGain > 0}
              onGain={(gain) => {
                setMasterGain(gain)
                if (gain > 0) setMasterBeforeMute(gain)
              }}
              onMute={() => {
                if (masterGain > 0) {
                  setMasterBeforeMute(masterGain)
                  setMasterGain(0)
                } else setMasterGain(masterBeforeMute || 100)
              }}
              onSolo={() => undefined}
              master
            />
            <div className="mixer-empty">Additional channels appear when sources or integrations are configured</div>
          </div>
        </div>
        <aside className="transition-dock">
          <div className="dock-heading"><b>Scene Transition</b></div>
          <div className="transition-controls-panel">
            <label>Type<select value={transition} onChange={(event) => setTransition(event.target.value)}><option>Cut</option><option>Fade</option><option>Slide</option></select></label>
            <label>Duration<input type="number" min={0} defaultValue={300} /></label>
            <div className="transition-actions"><button type="button" disabled>Cut</button><button type="button" disabled>Preview</button><button type="button" disabled={!obsConnected || !obsReady} onClick={() => void executeTransition()}>Execute</button></div>
            {transitionNotice && <small>{transitionNotice}</small>}
          </div>
        </aside>
      </section>
      <footer className="studio-status-bar">
        <span>Mode <b>{operatingMode === "local" ? "Local Studio" : "OBS"}</b></span>
        <span>OBS <b>{obsConnected ? "Connected" : "Disconnected"}</b></span>
        <span>Stream <b>{health.streaming === null ? "—" : health.streaming ? "On" : "Off"}</b></span>
        <span>Record <b>{health.recording === null ? "—" : health.recording ? "On" : "Off"}</b></span>
        <span>FPS <b>—</b></span>
        <span>Bitrate <b>—</b></span>
        <span>Dropped <b>—</b></span>
        <span>Canvas <b>1920 × 1080</b></span>
      </footer>
    </div>
  )
}

function PreviewCanvas({
  safeArea,
  connected,
  error,
  mode,
  localScene,
  onCreateScene,
  selectedSource,
  onSourceSelect,
  onSourceChange,
}: {
  safeArea: boolean
  connected: boolean
  error: string
  mode: "local" | "obs"
  localScene?: LocalScene
  onCreateScene: () => void
  selectedSource: string
  onSourceSelect: (id: string) => void
  onSourceChange: (id: string, patch: Partial<LocalSource>) => void
}) {
  const [interaction, setInteraction] = useState<{
    kind: "move" | "resize" | "rotate"
    sourceId: string
    handle?: string
    startClientX: number
    startClientY: number
    rect: DOMRect
    sourceX: number
    sourceY: number
    sourceWidth: number
    sourceHeight: number
    rotation: number
  }>()
  if (mode === "local") {
    return (
      <div className="preview-monitor local-preview">
        {localScene ? (
          <div
            className="preview-art local-art"
            onPointerMove={(event) => {
              if (!interaction) return
              const rect = interaction.rect
              const dx = (event.clientX - interaction.startClientX) / rect.width * 100
              const dy = (event.clientY - interaction.startClientY) / rect.height * 100
              if (interaction.kind === "move") {
                onSourceChange(interaction.sourceId, {
                  x: Math.max(0, Math.min(100 - interaction.sourceWidth, interaction.sourceX + dx)),
                  y: Math.max(0, Math.min(100 - interaction.sourceHeight, interaction.sourceY + dy)),
                })
              } else if (interaction.kind === "resize") {
                const handle = interaction.handle || "se"
                let x = interaction.sourceX
                let y = interaction.sourceY
                let width = interaction.sourceWidth
                let height = interaction.sourceHeight
                if (handle.includes("e")) width = Math.max(2, interaction.sourceWidth + dx)
                if (handle.includes("s")) height = Math.max(2, interaction.sourceHeight + dy)
                if (handle.includes("w")) { width = Math.max(2, interaction.sourceWidth - dx); x = interaction.sourceX + dx }
                if (handle.includes("n")) { height = Math.max(2, interaction.sourceHeight - dy); y = interaction.sourceY + dy }
                onSourceChange(interaction.sourceId, { x: Math.max(0, x), y: Math.max(0, y), width: Math.min(100 - x, width), height: Math.min(100 - y, height) })
              } else {
                const artRect = rect
                const centerX = artRect.left + (interaction.sourceX + interaction.sourceWidth / 2) / 100 * artRect.width
                const centerY = artRect.top + (interaction.sourceY + interaction.sourceHeight / 2) / 100 * artRect.height
                const startAngle = Math.atan2(interaction.startClientY - centerY, interaction.startClientX - centerX)
                const angle = Math.atan2(event.clientY - centerY, event.clientX - centerX)
                const degrees = interaction.rotation + (angle - startAngle) * 180 / Math.PI
                onSourceChange(interaction.sourceId, { rotation: Math.round(degrees) })
              }
            }}
            onPointerUp={(event) => {
              if (interaction) {
                try { event.currentTarget.releasePointerCapture(event.pointerId) } catch {}
                setInteraction(undefined)
              }
            }}
            onPointerLeave={() => undefined}
          >
            {localScene.sources.filter((source) => source.visible).map((source) => (
              <div
                key={source.id}
                className={`local-source local-source-${source.type}${selectedSource === source.id ? " selected" : ""}`}
                style={{ left: `${source.x}%`, top: `${source.y}%`, width: `${source.width}%`, height: `${source.height}%`, opacity: (source.opacity ?? 100) / 100, transform: `rotate(${source.rotation ?? 0}deg)` }}
                onPointerDown={(event) => {
                  if (source.locked) return
                  event.preventDefault()
                  event.stopPropagation()
                  event.currentTarget.setPointerCapture(event.pointerId)
                  const art = event.currentTarget.parentElement
                  if (!art) return
                  const rect = art.getBoundingClientRect()
                  onSourceSelect(source.id)
                  art.setPointerCapture(event.pointerId)
                  setInteraction({ kind:"move", sourceId:source.id, startClientX:event.clientX, startClientY:event.clientY, rect, sourceX:source.x, sourceY:source.y, sourceWidth:source.width, sourceHeight:source.height, rotation:source.rotation || 0 })
                }}
              >
                {selectedSource === source.id && (
                  <>
                    {["nw","n","ne","w","e","sw","s","se"].map((handle) => (
                      <i
                        key={handle}
                        className={`canvas-resize-handle handle-${handle}`}
                        onPointerDown={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          const art = event.currentTarget.parentElement?.parentElement
                          if (!art) return
                          art.setPointerCapture(event.pointerId)
                          setInteraction({ kind:"resize", sourceId:source.id, handle, startClientX:event.clientX, startClientY:event.clientY, rect:art.getBoundingClientRect(), sourceX:source.x, sourceY:source.y, sourceWidth:source.width, sourceHeight:source.height, rotation:source.rotation || 0 })
                        }}
                      />
                    ))}
                    <i
                      className="canvas-rotation-handle"
                      onPointerDown={(event) => {
                        event.preventDefault()
                        event.stopPropagation()
                        const art = event.currentTarget.parentElement?.parentElement
                        if (!art) return
                        art.setPointerCapture(event.pointerId)
                        setInteraction({ kind:"rotate", sourceId:source.id, startClientX:event.clientX, startClientY:event.clientY, rect:art.getBoundingClientRect(), sourceX:source.x, sourceY:source.y, sourceWidth:source.width, sourceHeight:source.height, rotation:source.rotation || 0 })
                      }}
                    />
                  </>
                )}
                <div className="source-content-viewport" style={{ position: "relative", width: "100%", height: "100%", minWidth: 0, minHeight: 0, boxSizing: "border-box", overflow: "hidden" }}>
                  {source.type === "text" ? (
                    <span style={{ fontSize: `${source.fontSize || 32}px`, color: source.color || "#ffffff", fontFamily: source.fontFamily || "Inter" }}>{source.text || source.name}</span>
                  ) : source.type === "image" ? (
                    source.mediaUrl ? (
                      <img src={source.mediaUrl} alt={source.name} style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }} />
                    ) : (
                      <span>Image: {source.name}</span>
                    )
                  ) : source.type === "video" ? (
                    source.mediaUrl ? (
                      <video src={source.mediaUrl} autoPlay loop muted playsInline style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }} />
                    ) : (
                      <span>Video: {source.name}</span>
                    )
                  ) : source.type === "widget" ? (
                    <WidgetRenderer kind={(source.widgetKind || "alert") as WidgetKind} mode="editor" />
                  ) : source.type === "overlay" ? (
                    <span>Overlay: {source.overlayId || "No project"}</span>
                  ) : source.name}
                </div>
              </div>
            ))}
            {safeArea && <div className="safe-area"><span>Action-safe area</span></div>}
          </div>
        ) : (
          <div className="preview-state">
            <Monitor size={24} />
            <b>No local scene</b>
            <button type="button" className="scene-create" onClick={onCreateScene}>Create scene</button>
          </div>
        )}
      </div>
    )
  }
  if (!connected) {
    return (
      <div className="preview-monitor preview-disconnected">
        <div className="preview-state">
          <Monitor size={20} />
          <b>OBS preview unavailable</b>
          <span>{error || "Connect OBS in Koneksi"}</span>
        </div>
      </div>
    )
  }
  return (
    <div className="preview-monitor">
      <div className="preview-art">
        <div className="preview-grid" />
        <div className="preview-obs-state">OBS connected · preview frames require supported OBS preview transport</div>
        {safeArea && <div className="safe-area"><span>Action-safe area</span></div>}
      </div>
    </div>
  )
}

function StudioMixerRow({
  name,
  icon,
  value,
  muted,
  solo,
  audible,
  master = false,
  onGain,
  onMute,
  onSolo,
}: {
  name: string
  icon: ReactNode
  value: number
  muted: boolean
  solo: boolean
  audible: boolean
  master?: boolean
  onGain: (value: number) => void
  onMute: () => void
  onSolo: () => void
}) {
  return (
    <div className={`studio-mixer-row${audible ? "" : " suppressed"}`}>
      <span>{icon}</span>
      <b>{name}</b>
      <div className="studio-meter unavailable" aria-label={`${name} meter unavailable`}><i /><i /><i /><i /><i /><i /><i /><i /></div>
      <input type="range" min={0} max={100} value={value} onChange={(event) => onGain(Number(event.target.value))} aria-label={`${name} gain`} />
      <output>{value}%</output>
      <button type="button" className={muted ? "active mute" : "mute"} title={`${muted ? "Unmute" : "Mute"} ${name}`} aria-pressed={muted} onClick={onMute}>M</button>
      {master ? <button type="button" disabled title="Master solo unavailable">S</button> : <button type="button" className={solo ? "active solo" : "solo"} title={`${solo ? "Disable" : "Enable"} solo ${name}`} aria-pressed={solo} onClick={onSolo}>S</button>}
      <button type="button" title={`${name} settings`} aria-label={`${name} settings`}>•••</button>
    </div>
  )
}

function LocalProperties({ source, onChange }: { source?: LocalSource; onChange: (patch: Partial<LocalSource>) => void }) {
  const [mediaItems, setMediaItems] = useState<{ id: string; name: string; url: string; kind: "image" | "video" }[]>([])
  const [savedOverlays, setSavedOverlays] = useState<{ id: string; name: string }[]>([])
  const [mediaStatus, setMediaStatus] = useState<string>("")

  useEffect(() => {
    if (!source) return
    if (source.type === "image" || source.type === "video") {
      fetch("/api/media").then(async (r) => {
        if (!r.ok) return
        const data = await r.json()
        if (Array.isArray(data.media)) setMediaItems(data.media)
      }).catch(() => undefined)
    }
    if (source.type === "overlay") {
      fetch("/api/saved-overlays").then(async (r) => {
        if (!r.ok) return
        const data = await r.json()
        if (Array.isArray(data["saved-overlays"])) setSavedOverlays(data["saved-overlays"])
      }).catch(() => undefined)
    }
  }, [source?.type])

  async function saveCurrentMedia() {
    if (!source?.mediaUrl?.trim()) return
    const next = [
      ...mediaItems,
      { id: `med_${Date.now()}`, name: source.name, url: source.mediaUrl.trim(), kind: source.type === "video" ? "video" as const : "image" as const },
    ]
    const r = await fetch("/api/media", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) })
    if (r.ok) {
      setMediaItems(next)
      setMediaStatus("Saved to Media Library")
    }
  }

  async function saveCurrentOverlay() {
    if (!source?.overlayId?.trim()) return
    const next = [
      ...savedOverlays.filter((o) => o.id !== source.overlayId?.trim()),
      { id: source.overlayId.trim(), name: source.name },
    ]
    const r = await fetch("/api/saved-overlays", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) })
    if (r.ok) {
      setSavedOverlays(next)
      setMediaStatus("Saved to Overlays")
    }
  }

  if (!source) return <div className="context-empty"><b>No source selected</b><span>Select a source to edit its properties.</span></div>
  return (
    <div className="properties-panel">
      <label>Name<input value={source.name} onChange={(event) => onChange({ name: event.target.value })} /></label>
      <label>Position X<input type="number" value={Math.round(source.x / 100 * 1920)} onChange={(event) => onChange({ x: Number(event.target.value) / 1920 * 100 })} /></label>
      <label>Position Y<input type="number" value={Math.round(source.y / 100 * 1080)} onChange={(event) => onChange({ y: Number(event.target.value) / 1080 * 100 })} /></label>
      <label>Width<input type="number" min={1} value={Math.round(source.width / 100 * 1920)} onChange={(event) => onChange({ width: Number(event.target.value) / 1920 * 100 })} /></label>
      <label>Height<input type="number" min={1} value={Math.round(source.height / 100 * 1080)} onChange={(event) => onChange({ height: Number(event.target.value) / 1080 * 100 })} /></label>
      <label>Opacity<input type="range" min={0} max={100} value={source.opacity ?? 100} onChange={(event) => onChange({ opacity: Number(event.target.value) })} /></label>
      <label>Rotation<input type="number" value={source.rotation ?? 0} onChange={(event) => onChange({ rotation: Number(event.target.value) })} /></label>
      <label className="checkbox"><input type="checkbox" checked={source.visible} onChange={(event) => onChange({ visible: event.target.checked })} /> Visible</label>
      {source.type === "text" && (
        <>
          <label>Text<textarea value={source.text || ""} onChange={(event) => onChange({ text: event.target.value })} /></label>
          <label>Font size<input type="number" min={8} value={source.fontSize || 32} onChange={(event) => onChange({ fontSize: Number(event.target.value) })} /></label>
          <label>Text color<input type="color" value={source.color || "#ffffff"} onChange={(event) => onChange({ color: event.target.value })} /></label>
        </>
      )}
      {(source.type === "image" || source.type === "video") && (
        <>
          <label>Media URL<input type="url" placeholder="https://..." value={source.mediaUrl || ""} onChange={(event) => onChange({ mediaUrl: event.target.value })} /></label>
          <button type="button" className="scene-create" onClick={() => void saveCurrentMedia()}>Save to Media Library</button>
          {mediaItems.filter((item) => item.kind === source.type).map((item) => (
            <button key={item.id} type="button" className="canvas-tool" onClick={() => onChange({ mediaUrl: item.url, name: item.name })}>
              Use: {item.name}
            </button>
          ))}
        </>
      )}
      {source.type === "overlay" && (
        <>
          <label>Overlay ID<input value={source.overlayId || ""} onChange={(event) => onChange({ overlayId: event.target.value })} /></label>
          <button type="button" className="scene-create" onClick={() => void saveCurrentOverlay()}>Save Overlay</button>
          {savedOverlays.map((item) => (
            <button key={item.id} type="button" className="canvas-tool" onClick={() => onChange({ overlayId: item.id, name: item.name })}>
              Use: {item.name}
            </button>
          ))}
        </>
      )}
      {mediaStatus && <small>{mediaStatus}</small>}
    </div>
  )
}
