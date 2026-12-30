import { AudioMixer } from "./AudioMixer"
import { ActivityFeed } from "./ActivityFeed"
import { dashboardHeaders } from "./studioSettings"
import { useDocks } from "./useDocks"
import { useLive, LiveGraphic } from "./signal/Live"
import type { Layer } from "./signal/model"
import { CaptureInput } from "./CaptureInput"
import { SourcePicker } from "./SourcePicker"
import type { Entry } from "./sourceLibrary"
import { loadStudioSettings, parseStudio } from "./studioRecovery"
import { SettingsAccessError, saveSetting } from "./studioSettings"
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
  Monitor,
  Radio,
  Redo2,
  Settings2,
  Undo2,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { WidgetKind } from "@tikwiwid/shared"
import { WidgetRenderer } from "./WidgetRenderer"
import { Controls } from "./signal/Controls"
import { defaultWidgetConfig } from "@tikwiwid/shared"
import "./widget-renderer.css"
import "./studio.css"

type LocalSource = {
  id: string
  name: string
  type: Entry["kind"]
  widgetConfig?: Entry["widgetConfig"]
  instanceId?: string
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
type LocalScene = {
  transition?: string
  width?: number
  height?: number
  id: string
  name: string
  sources: LocalSource[]
}

export function StudioWorkspace({ focusId }: { focusId?: string } = {}) {
  const [selectedSource, setSelectedSource] = useState(focusId ?? "camera")
  const [liveMode, setLiveMode] = useState(false)
  const live = useLive(true)
  const [studioMode, setStudioMode] = useState(false)
  const [safeArea, setSafeArea] = useState(false)
  const docks = useDocks()
  const leftCollapsed = !docks.layout.left,
    rightCollapsed = !docks.layout.right
  const setLeftCollapsed = (hidden: boolean) => docks.change({ left: hidden ? 0 : 220 })
  const setRightCollapsed = (hidden: boolean) => docks.change({ right: hidden ? 0 : 280 })

  const [obsConnected, setObsConnected] = useState(false)
  const [obsReady, setObsReady] = useState(false)
  const [obsScenes, setObsScenes] = useState<string[]>([])
  const [obsSources, setObsSources] = useState<
    Array<{ sceneItemId: number; sourceName: string; visible: boolean }>
  >([])
  const [activeObsScene, setActiveObsScene] = useState("")
  const [obsError, setObsError] = useState("")
  const [transition, setTransition] = useState("Fade")
  const [transitionNotice, setTransitionNotice] = useState("")
  const [health, setHealth] = useState<{
    streaming: boolean | null
    recording: boolean | null
    statsAvailable: boolean
  }>({ streaming: null, recording: null, statsAvailable: false })
  const [outputBusy, setOutputBusy] = useState(false)
  const [outputMessage, notify] = useState("")
  const sequence = useRef(0)
  async function outputChange(output: "streaming" | "recording") {
    const enabled = !health[output]
    if (
      outputBusy ||
      health[output] === null ||
      !window.confirm((enabled ? "Start " : "Stop ") + output + " in OBS? This affects OBS Program.")
    )
      return
    sequence.current++
    setOutputBusy(true)
    notify("")
    try {
      const response = await fetch("/api/obs/outputs", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...dashboardHeaders() },
        body: JSON.stringify({ output, enabled, confirmed: true }),
        signal: AbortSignal.timeout(18000),
      })
      if (!response.ok) throw Error()
      const state = await response.json()
      setHealth({ ...state, statsAvailable: false })
      if (response.status === 202) notify("Waiting for OBS to confirm " + output)
    } catch {
      notify("Output change unconfirmed. Check OBS before retrying.")
    } finally {
      setOutputBusy(false)
    }
  }
  const [operatingMode, setOperatingMode] = useState<"local" | "obs">("local")
  const [localScenes, setLocalScenes] = useState<LocalScene[]>([])
  const [selectedLocalScene, setSelectedLocalScene] = useState("")
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false)
  const [rightTab, setRightTab] = useState<"chat" | "events" | "properties">("properties")
  const [mode, setMode] = useState<"loading" | "server" | "draft">("loading")
  const loaded = mode !== "loading"
  const [attempt, setAttempt] = useState(0)
  const [draftMessage, setDraftMessage] = useState("")
  const draftKey = "tikwiwid.studio.offline.v1"
  const [saveError, setSaveError] = useState("")
  const savedState = useRef("")
  const [saveAttempt, retrySave] = useState(0)
  const undoStack = useRef<LocalScene[][]>([])
  const redoStack = useRef<LocalScene[][]>([])
  const copiedSource = useRef<LocalSource | undefined>(undefined)

  const preview = localScenes.find((s) => s.id === selectedLocalScene)
  const resolution = (preview?.width ?? 1920) + " × " + (preview?.height ?? 1080)
  const [program, take] = useState<LocalScene>()
  const [duration, setDuration] = useState(300)
  const [effect, setEffect] = useState("Cut")
  const [revision, bump] = useState(0)
  const [dragging, drag] = useState(false)
  const checkpoint = () => {
    undoStack.current = [...undoStack.current.slice(-49), localScenes]
    redoStack.current = []
  }
  function travel(forward: boolean) {
    const next = (forward ? redoStack : undoStack).current.pop()
    if (!next) return
    ;(forward ? undoStack : redoStack).current.push(localScenes)
    setLocalScenes(next)
    if (!next.some((s) => s.id === selectedLocalScene)) setSelectedLocalScene(next[0]?.id ?? "")
  }
  const updateLocalScenes = (updater: (current: LocalScene[]) => LocalScene[]) => {
    checkpoint()
    setLocalScenes(updater)
  }
  function transfer(kind: string) {
    if (!preview) return
    take(preview)
    setEffect(kind)
    bump((n) => n + 1)
    setTransitionNotice("")
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName)) return
      if (operatingMode !== "local" || dragging || document.querySelector('dialog[open],[role="dialog"]'))
        return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault()
        travel(event.shiftKey)
        return
      }
      const scene = localScenes.find((item) => item.id === selectedLocalScene)
      if (event.key === "Escape") {
        setSelectedSource("")
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault()
        if (scene?.sources[0]) setSelectedSource(scene.sources[0].id)
        return
      }
      const source = scene?.sources.find((item) => item.id === selectedSource)
      if (!source || source.locked) return
      const step = event.shiftKey ? 10 : 1
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault()
        const dx = (step / (scene?.width ?? 1920)) * 100
        const dy = (step / (scene?.height ?? 1080)) * 100
        const patch =
          event.key === "ArrowLeft"
            ? { x: source.x - dx }
            : event.key === "ArrowRight"
              ? { x: source.x + dx }
              : event.key === "ArrowUp"
                ? { y: source.y - dy }
                : { y: source.y + dy }
        updateLocalScenes((current) =>
          current.map((item) =>
            item.id === selectedLocalScene
              ? {
                  ...item,
                  sources: item.sources.map((candidate) =>
                    candidate.id === source.id ? { ...candidate, ...patch } : candidate,
                  ),
                }
              : item,
          ),
        )
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        updateLocalScenes((current) =>
          current.map((item) =>
            item.id === selectedLocalScene
              ? { ...item, sources: item.sources.filter((candidate) => candidate.id !== source.id) }
              : item,
          ),
        )
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        event.preventDefault()
        updateLocalScenes((current) =>
          current.map((item) =>
            item.id === selectedLocalScene
              ? {
                  ...item,
                  sources: [
                    ...item.sources,
                    {
                      ...source,
                      id: crypto.randomUUID(),
                      name: source.name + " copy",
                      x: source.x + 1,
                      y: source.y + 1,
                    },
                  ],
                }
              : item,
          ),
        )
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
        copiedSource.current = source
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v" && copiedSource.current) {
        event.preventDefault()
        const copy = {
          ...copiedSource.current,
          id: crypto.randomUUID(),
          name: copiedSource.current.name + " copy",
          x: copiedSource.current.x + 1,
          y: copiedSource.current.y + 1,
        }
        updateLocalScenes((current) =>
          current.map((item) =>
            item.id === selectedLocalScene ? { ...item, sources: [...item.sources, copy] } : item,
          ),
        )
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [localScenes, selectedLocalScene, selectedSource, dragging, operatingMode])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let draft: ReturnType<typeof parseStudio<LocalScene>> | undefined
    try {
      const raw = sessionStorage.getItem(draftKey)
      if (raw) draft = parseStudio<LocalScene>(raw)
    } catch {
      /* Browser storage may be disabled. */
    }

    function showDraft(message: string) {
      setLocalScenes(draft?.scenes ?? [])
      setSelectedLocalScene(draft?.selectedScene ?? "")
      setDraftMessage(message)
      setMode("draft")
    }
    if (draft?.scenes.length && !attempt) {
      showDraft("Offline draft restored in this tab.")
      return
    }

    loadStudioSettings(signal)
      .then((settings) => {
        if (signal.aborted) return
        const server = parseStudio<LocalScene>(settings.studio_local_state)
        savedState.current = JSON.stringify(server)
        // Only an explicit reconnect imports drafts. Never replace existing scenes.
        const additions = draft?.scenes.filter((d) => !server.scenes.some((s) => s.id === d.id)) ?? []
        setLocalScenes([...server.scenes, ...additions])
        setSelectedLocalScene(draft?.selectedScene || server.selectedScene)
        setTransition(
          server.scenes.find((scene) => scene.id === server.selectedScene)?.transition ?? "Fade",
        )
        if (!additions.length) {
          try {
            sessionStorage.removeItem(draftKey)
          } catch {
            /* Storage unavailable */
          }
        }
        undoStack.current = []
        redoStack.current = []
        setSaveError("")
        setMode("server")
      })
      .catch((error) => {
        if (!signal.aborted)
          showDraft(
            error instanceof SettingsAccessError
              ? "Studio requires API access. Editing a separate draft in this tab."
              : "Studio unavailable. Editing a separate draft in this tab.",
          )
      })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (mode === "loading" || dragging) return
    const value = JSON.stringify({ scenes: localScenes, selectedScene: selectedLocalScene })
    if (mode === "draft") {
      try {
        sessionStorage.setItem(draftKey, value)
      } catch {
        setSaveError("Draft in memory only. Keep Studio open.")
      }
      return
    }
    if (value === savedState.current) return
    setSaveError("")
    savedState.current = value
    void saveSetting("studio_local_state", value)
      .then(() => {
        try {
          sessionStorage.removeItem(draftKey)
        } catch {
          /* Storage unavailable */
        }
      })
      .catch(() => {
        if (savedState.current === value) setSaveError("Scene could not be saved")
      })
  }, [mode, localScenes, selectedLocalScene, dragging, saveAttempt])

  const createLocalScene = () => {
    if (!loaded) return
    const id = crypto.randomUUID()
    const scene = {
      id,
      name: `${mode === "draft" ? "Draft" : "Scene"} ${localScenes.length + 1}`,
      sources: [],
    }
    updateLocalScenes((current) => [...current, scene])
    setSelectedLocalScene(id)
  }

  const addLocalSource = (entry: Entry) => {
    const sceneId = selectedLocalScene || crypto.randomUUID()
    const id = crypto.randomUUID()
    const type = entry.kind
    const source: LocalSource = {
      id,
      type,
      name: entry.name,
      text: entry.text ?? (type === "text" ? "LIVE STREAM" : undefined),
      fontSize: 32,
      color: "#ffffff",
      fontFamily: "Inter",
      mediaUrl: entry.mediaUrl,
      overlayId: entry.overlayId,
      widgetKind: entry.widgetKind,
      widgetConfig: entry.widgetConfig,
      instanceId: entry.instanceId,
      x: 12,
      y: 12,
      width: 35,
      height: type === "widget" ? 30 : 24,
      rotation: 0,
      opacity: entry.opacity ?? 100,
      visible: true,
      locked: false,
    }
    if (entry.original) Object.assign(source, entry.original, { id, mediaUrl: entry.mediaUrl })
    updateLocalScenes((current) =>
      current.length
        ? current.map((scene) =>
            scene.id === sceneId ? { ...scene, sources: [...scene.sources, source] } : scene,
          )
        : [{ id: sceneId, name: mode === "draft" ? "Draft 1" : "Scene 1", sources: [source] }],
    )
    setSelectedLocalScene(sceneId)
    setSelectedSource(id)
    setRightTab("properties")
    setSourcePickerOpen(false)
  }

  useEffect(() => {
    let stopped = false
    const refresh = async () => {
      const ticket = ++sequence.current
      try {
        const statusResponse = await fetch("/api/obs/status")
        if (!statusResponse.ok) throw new Error()
        const statusResult = await statusResponse.json()
        if (stopped || ticket !== sequence.current) return
        const connected = statusResult.status?.connectionState === "connected"
        setObsConnected(connected)
        if (!connected || !statusResult.status?.controlsConfigured) {
          setObsReady(false)
          setHealth({ streaming: null, recording: null, statsAvailable: false })
        }
        if (!connected) {
          setObsScenes([])
          setObsSources([])
          setActiveObsScene("")
          setObsError("OBS is not connected")
          return
        }
        if (!statusResult.status?.controlsConfigured || !dashboardHeaders().Authorization) {
          setObsError("Configure OBS API access in Settings")
          return
        }
        const outputs = await fetch("/api/obs/outputs", {
          headers: dashboardHeaders(),
          signal: AbortSignal.timeout(6500),
        })
        if (stopped || ticket !== sequence.current) return
        if (outputs.ok) {
          const state = await outputs.json()
          setHealth({ ...state, statsAvailable: false })
          notify((old) => (old.startsWith("Waiting for OBS") ? "" : old))
        } else setHealth({ streaming: null, recording: null, statsAvailable: false })
        const sceneResponse = await fetch("/api/obs/scenes", { headers: dashboardHeaders() })
        if (!sceneResponse.ok) throw new Error("OBS scene list unavailable")
        const sceneResult = await sceneResponse.json()
        if (stopped) return
        setObsReady(true)
        setObsScenes(sceneResult.scenes || [])
        setActiveObsScene(sceneResult.activeScene || "")
        setObsError("")
        if (sceneResult.activeScene) {
          const sourceResponse = await fetch(
            `/api/obs/sources?sceneName=${encodeURIComponent(sceneResult.activeScene)}`,
            { headers: dashboardHeaders() },
          )
          if (!sourceResponse.ok) throw new Error("OBS source list unavailable")
          const sourceResult = await sourceResponse.json()
          setObsSources(sourceResult.sources || [])
        }
      } catch (error) {
        if (!stopped) {
          setObsReady(false)
          setObsConnected(false)
          setObsScenes([])
          setObsSources([])
          setHealth({ streaming: null, recording: null, statsAvailable: false })
          setObsError(error instanceof Error ? error.message : "OBS unavailable")
        }
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 7000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [])

  const executeTransition = async () => {
    setTransitionNotice("")
    const response = await fetch("/api/obs/action", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...dashboardHeaders() },
      body: JSON.stringify({ type: "transition", transitionName: transition, durationMs: duration }),
    })
    if (!response.ok) {
      setTransitionNotice(obsConnected ? "OBS transition action unavailable" : "Connect OBS first")
      return
    }
    setTransitionNotice("OBS transition executed")
  }

  useEffect(() => {
    if (!obsConnected) {
      setObsReady(false)
    }
  }, [obsConnected])

  const switchObsScene = async (sceneName: string) => {
    const response = await fetch("/api/obs/action", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...dashboardHeaders() },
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
          <b className="sg-brand">Studio</b>
          <select
            aria-label="Layout preset"
            className="toolbar-select"
            value={docks.layout.preset}
            onChange={(e) => docks.select(e.target.value)}
          >
            {docks.names.map((n) => (
              <option key={n}>{n}</option>
            ))}
            <option disabled>Custom</option>
          </select>
          <button
            className="toolbar-select"
            type="button"
            onClick={() => setOperatingMode((mode) => (mode === "local" ? "obs" : "local"))}
          >
            {operatingMode === "local" ? "Local Studio" : "OBS"} <ChevronDown size={14} />
          </button>
          <span className={`connection-state ${obsConnected ? "online" : ""}`}>
            <i /> {obsConnected ? "OBS connected" : "OBS disconnected"}
          </span>
        </div>
        <div className="studio-toolbar-center">
          <span className="technical">{resolution}</span>
          <span className="technical">{operatingMode === "local" ? "Local" : "OBS"}</span>
        </div>
        <div className="studio-toolbar-actions">
          <button
            type="button"
            className="toolbar-icon"
            title="Undo"
            disabled={operatingMode !== "local" || !undoStack.current.length}
            onClick={() => travel(false)}
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="toolbar-icon"
            title="Redo"
            disabled={operatingMode !== "local" || !redoStack.current.length}
            onClick={() => travel(true)}
          >
            <Redo2 size={16} />
          </button>
          <button
            type="button"
            className="record-button"
            disabled={!obsReady || health.recording === null || outputBusy}
            onClick={() => void outputChange("recording")}
            title="Control recording in OBS Program"
          >
            <CircleStop size={15} />
            {health.recording ? "Stop recording" : "Record"}
          </button>
          <button
            type="button"
            className="live-button"
            disabled={!obsReady || health.streaming === null || outputBusy}
            onClick={() => void outputChange("streaming")}
            title="Control streaming in OBS Program"
          >
            <Radio size={15} />
            {health.streaming ? "Stop stream" : "Go Live"}
          </button>
        </div>
      </header>
      {sourcePickerOpen && <SourcePicker add={addLocalSource} close={() => setSourcePickerOpen(false)} />}
      <div
        className="studio-panels"
        data-reverse={docks.layout.reverse}
        style={{ gridTemplateColumns: docks.columns }}
      >
        {!leftCollapsed && (
          <aside
            className="scene-dock"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (e.dataTransfer.getData("application/x-dock") === "right")
                docks.change({ reverse: !docks.layout.reverse })
            }}
          >
            <div className="dock-tools">
              <span
                draggable
                onDragStart={(e) => e.dataTransfer.setData("application/x-dock", "left")}
                title="Drag onto the opposite dock"
              >
                <GripVertical size={14} />
              </span>
              <input
                type="range"
                aria-label="Resize scene dock"
                min="180"
                max="380"
                value={docks.layout.left}
                onChange={(e) => docks.change({ left: Number(e.target.value) })}
              />
              <button onClick={() => docks.change({ reverse: !docks.layout.reverse })} title="Swap docks">
                ⇄
              </button>
            </div>
            <div className="dock-heading">
              <b>Scenes</b>
              <button type="button" title="Collapse scenes" onClick={() => setLeftCollapsed(true)}>
                <ChevronLeft size={16} />
              </button>
            </div>
            <div className="scene-list">
              {operatingMode === "obs" ? (
                <>
                  {(obsConnected ? obsScenes : []).map((item) => (
                    <button
                      type="button"
                      key={item}
                      className={activeObsScene === item ? "scene-row active" : "scene-row"}
                      onClick={() => void switchObsScene(item).catch(() => setObsError("OBS unavailable"))}
                    >
                      <Monitor size={15} />
                      <span>{item}</span>
                      <small>OBS</small>
                    </button>
                  ))}
                  {!obsConnected && <div className="studio-empty-list">OBS scenes unavailable</div>}
                </>
              ) : (
                <>
                  {localScenes.map((scene) => (
                    <button
                      type="button"
                      key={scene.id}
                      className={selectedLocalScene === scene.id ? "scene-row active" : "scene-row"}
                      onClick={() => {
                        setSelectedLocalScene(scene.id)
                        setSelectedSource("")
                        setTransition(scene.transition ?? "Fade")
                      }}
                    >
                      <Monitor size={15} />
                      <span>{scene.name}</span>
                      <small>{scene.sources.length}</small>
                    </button>
                  ))}
                  {localScenes.length === 0 && <div className="studio-empty-list">No local scenes</div>}
                  <button
                    type="button"
                    className="scene-create"
                    disabled={!loaded}
                    onClick={createLocalScene}
                  >
                    Create scene
                  </button>
                </>
              )}
            </div>
            <div className="dock-heading sources-heading">
              <b>Sources</b>
              <button type="button" title="Source settings">
                <Settings2 size={15} />
              </button>
            </div>
            <div className="source-list">
              {operatingMode === "obs" ? (
                <>
                  {(obsConnected ? obsSources : []).map((item) => (
                    <div
                      role="button"
                      tabIndex={0}
                      key={item.sceneItemId}
                      className={selectedSource === item.sourceName ? "source-row active" : "source-row"}
                      onClick={() => setSelectedSource(item.sourceName)}
                    >
                      <GripVertical size={14} className="drag" />
                      <button
                        type="button"
                        className="source-icon"
                        title={item.visible ? "Visible in OBS" : "Hidden in OBS"}
                        onClick={(event) => event.stopPropagation()}
                      >
                        {item.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                      </button>
                      <span>
                        <b>{item.sourceName}</b>
                        <small>OBS source</small>
                      </span>
                      <button
                        type="button"
                        className="source-lock"
                        title="OBS source"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <Lock size={14} />
                      </button>
                    </div>
                  ))}
                  {!obsConnected && <div className="studio-empty-list">Connect OBS to list sources</div>}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!loaded}
                    className="scene-create"
                    onClick={() => setSourcePickerOpen(true)}
                  >
                    Add source
                  </button>
                  {mode === "loading" && (
                    <p className="ops-note" role="status">
                      Loading Studio…
                    </p>
                  )}
                  {mode === "draft" && (
                    <div className="ops-note" role="status">
                      {draftMessage}
                      <button
                        type="button"
                        className="scene-create"
                        onClick={() => {
                          setMode("loading")
                          setAttempt((n) => n + 1)
                        }}
                      >
                        {localScenes.length ? "Reconnect & add draft scenes" : "Retry connection"}
                      </button>
                    </div>
                  )}
                  {saveError && (
                    <p role="alert">
                      {saveError}{" "}
                      {mode === "server" && (
                        <button
                          onClick={() => {
                            savedState.current = ""
                            retrySave((n) => n + 1)
                          }}
                        >
                          Retry save
                        </button>
                      )}
                    </p>
                  )}
                  {(localScenes.find((scene) => scene.id === selectedLocalScene)?.sources || []).map(
                    (source, index) => (
                      <div
                        role="button"
                        tabIndex={0}
                        key={source.id}
                        className={selectedSource === source.id ? "source-row active" : "source-row"}
                        onClick={() => setSelectedSource(source.id)}
                      >
                        <GripVertical size={14} className="drag" />
                        <button
                          type="button"
                          className="source-icon"
                          title={source.visible ? "Hide source" : "Show source"}
                          onClick={(event) => {
                            event.stopPropagation()
                            updateLocalScenes((current) =>
                              current.map((scene) =>
                                scene.id === selectedLocalScene
                                  ? {
                                      ...scene,
                                      sources: scene.sources.map((s) =>
                                        s.id === source.id ? { ...s, visible: !s.visible } : s,
                                      ),
                                    }
                                  : scene,
                              ),
                            )
                          }}
                        >
                          {source.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <span title={source.name}>
                          <b>{source.name}</b>
                          <small>{source.type}</small>
                        </span>
                        <button
                          type="button"
                          className="source-lock"
                          title={source.locked ? "Unlock source" : "Lock source"}
                          onClick={(event) => {
                            event.stopPropagation()
                            updateLocalScenes((current) =>
                              current.map((scene) =>
                                scene.id === selectedLocalScene
                                  ? {
                                      ...scene,
                                      sources: scene.sources.map((s) =>
                                        s.id === source.id ? { ...s, locked: !s.locked } : s,
                                      ),
                                    }
                                  : scene,
                              ),
                            )
                          }}
                        >
                          <Lock size={13} opacity={source.locked ? 1 : 0.4} />
                        </button>
                        <button
                          type="button"
                          className="source-lock"
                          title="Move up"
                          disabled={index === 0 || source.locked}
                          onClick={(event) => {
                            event.stopPropagation()
                            updateLocalScenes((current) =>
                              current.map((scene) => {
                                if (scene.id !== selectedLocalScene) return scene
                                const next = [...scene.sources]
                                if (index > 0)
                                  [next[index - 1], next[index]] = [next[index], next[index - 1]]
                                return { ...scene, sources: next }
                              }),
                            )
                          }}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="source-lock"
                          title="Remove from scene"
                          disabled={source.locked}
                          onClick={(event) => {
                            event.stopPropagation()
                            updateLocalScenes((current) =>
                              current.map((scene) =>
                                scene.id === selectedLocalScene
                                  ? {
                                      ...scene,
                                      sources: scene.sources.filter((s) => s.id !== source.id),
                                    }
                                  : scene,
                              ),
                            )
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ),
                  )}
                </>
              )}
            </div>
          </aside>
        )}

        <main className="canvas-area">
          {leftCollapsed && (
            <button
              type="button"
              className="dock-expand left"
              onClick={() => setLeftCollapsed(false)}
              title="Expand scenes"
            >
              <ChevronRight size={16} />
            </button>
          )}
          <div className="canvas-toolbar">
            <div>
              <button
                type="button"
                className={liveMode ? "canvas-tool active" : "canvas-tool"}
                onClick={() => setLiveMode(!liveMode)}
              >
                {liveMode ? (live.connected ? "Live events" : "Reconnecting…") : "Test graphics"}
              </button>
              <button
                type="button"
                className={studioMode ? "canvas-tool active" : "canvas-tool"}
                disabled={!preview || operatingMode !== "local"}
                onClick={() => {
                  if (!studioMode) transfer("Cut")
                  setStudioMode(!studioMode)
                }}
              >
                Studio Mode
              </button>
              <button
                type="button"
                className={safeArea ? "canvas-tool active" : "canvas-tool"}
                onClick={() => setSafeArea((value) => !value)}
              >
                Safe area
              </button>
            </div>
            <div className="canvas-resolution">
              <span>
                {localScenes.find((s) => s.id === selectedLocalScene)?.width ?? 1920} ×{" "}
                {localScenes.find((s) => s.id === selectedLocalScene)?.height ?? 1080}
              </span>
            </div>
          </div>
          {studioMode && operatingMode === "local" ? (
            <div className="studio-monitors">
              <section>
                <header>Preview</header>
                <PreviewCanvas
                  events={liveMode ? live.events : undefined}
                  safeArea={safeArea}
                  connected={obsConnected}
                  error={obsError}
                  mode={operatingMode}
                  localScene={localScenes.find((scene) => scene.id === selectedLocalScene)}
                  onCreateScene={createLocalScene}
                  selectedSource={selectedSource}
                  onSourceSelect={setSelectedSource}
                  onGesture={(active) => {
                    if (active) checkpoint()
                    drag(active)
                  }}
                  onSourceChange={(id, patch) =>
                    setLocalScenes((current) =>
                      current.map((scene) =>
                        scene.id === selectedLocalScene
                          ? {
                              ...scene,
                              sources: scene.sources.map((source) =>
                                source.id === id ? { ...source, ...patch } : source,
                              ),
                            }
                          : scene,
                      ),
                    )
                  }
                />
              </section>
              <section className="program-monitor">
                <header>Program · {program?.name}</header>
                <div
                  inert
                  key={revision}
                  className="program-frame"
                  style={{ animationName: "take" + effect, animationDuration: duration + "ms" }}
                >
                  <PreviewCanvas
                    events={live.events}
                    safeArea={false}
                    connected={false}
                    error=""
                    mode="local"
                    localScene={program}
                    onCreateScene={() => {}}
                    selectedSource=""
                    onSourceSelect={() => {}}
                    onSourceChange={() => {}}
                  />
                </div>
              </section>
            </div>
          ) : (
            <PreviewCanvas
              events={liveMode ? live.events : undefined}
              safeArea={safeArea}
              connected={obsConnected}
              error={obsError}
              mode={operatingMode}
              localScene={localScenes.find((scene) => scene.id === selectedLocalScene)}
              onCreateScene={createLocalScene}
              selectedSource={selectedSource}
              onSourceSelect={setSelectedSource}
              onGesture={(active) => {
                if (active) checkpoint()
                drag(active)
              }}
              onSourceChange={(id, patch) =>
                setLocalScenes((current) =>
                  current.map((scene) =>
                    scene.id === selectedLocalScene
                      ? {
                          ...scene,
                          sources: scene.sources.map((source) =>
                            source.id === id ? { ...source, ...patch } : source,
                          ),
                        }
                      : scene,
                  ),
                )
              }
            />
          )}
          <div className="canvas-footer">
            <div>
              <button
                type="button"
                title="Fullscreen preview"
                onClick={() => document.querySelector(".canvas-area")?.requestFullscreen()}
              >
                <Expand size={15} />
              </button>
              <button type="button" title="Preview fitted automatically" disabled>
                <AlignCenter size={15} />
              </button>
            </div>
            <span>Canvas {resolution}</span>
          </div>
        </main>

        {!rightCollapsed && (
          <aside
            className="inspector-dock"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (e.dataTransfer.getData("application/x-dock") === "left")
                docks.change({ reverse: !docks.layout.reverse })
            }}
          >
            <div className="dock-tools">
              <span
                draggable
                onDragStart={(e) => e.dataTransfer.setData("application/x-dock", "right")}
                title="Drag onto the opposite dock"
              >
                <GripVertical size={14} />
              </span>
              <input
                type="range"
                aria-label="Resize inspector dock"
                min="180"
                max="380"
                value={docks.layout.right}
                onChange={(e) => docks.change({ right: Number(e.target.value) })}
              />
              <button onClick={() => docks.change({ reverse: !docks.layout.reverse })} title="Swap docks">
                ⇄
              </button>
            </div>
            <div className="inspector-tabs">
              <button
                type="button"
                className={rightTab === "chat" ? "active" : ""}
                onClick={() => setRightTab("chat")}
              >
                Chat
              </button>
              <button
                type="button"
                className={rightTab === "events" ? "active" : ""}
                onClick={() => setRightTab("events")}
              >
                Events
              </button>
              <button
                type="button"
                className={rightTab === "properties" ? "active" : ""}
                onClick={() => setRightTab("properties")}
              >
                Properties
              </button>
              <button
                type="button"
                className="collapse"
                title="Collapse inspector"
                onClick={() => setRightCollapsed(true)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
            {rightTab !== "properties" && <ActivityFeed {...live} chat={rightTab === "chat"} />}
            {rightTab === "properties" && (
              <LocalProperties
                canvasWidth={preview?.width ?? 1920}
                canvasHeight={preview?.height ?? 1080}
                source={localScenes
                  .find((scene) => scene.id === selectedLocalScene)
                  ?.sources.find((source) => source.id === selectedSource)}
                onChange={(patch) => {
                  updateLocalScenes((current) =>
                    current.map((scene) =>
                      scene.id === selectedLocalScene
                        ? {
                            ...scene,
                            sources: scene.sources.map((source) =>
                              source.id === selectedSource ? { ...source, ...patch } : source,
                            ),
                          }
                        : scene,
                    ),
                  )
                }}
              />
            )}
          </aside>
        )}
        {rightCollapsed && (
          <button
            type="button"
            className="dock-expand right"
            onClick={() => setRightCollapsed(false)}
            title="Expand inspector"
          >
            <ChevronLeft size={16} />
          </button>
        )}
      </div>

      <section className="mixer-dock">
        <AudioMixer />
        <aside className="transition-dock">
          <div className="dock-heading">
            <b>Scene Transition</b>
          </div>
          <div className="transition-controls-panel">
            <label>
              Type
              <select value={transition} onChange={(event) => setTransition(event.target.value)}>
                <option>Cut</option>
                <option>Fade</option>
                <option>Slide</option>
                <option>Zoom</option>
                <option>Wipe</option>
              </select>
            </label>
            <label>
              Duration
              <input
                type="number"
                min={0}
                max={5000}
                value={duration}
                onChange={(e) => setDuration(Math.min(5000, Math.max(0, Number(e.target.value))))}
              />
            </label>
            <div className="transition-actions">
              {operatingMode === "local" ? (
                <>
                  <button disabled={!studioMode || !preview} onClick={() => transfer("Cut")}>
                    Cut
                  </button>
                  <button
                    title="Update local Program"
                    disabled={!studioMode || !preview}
                    onClick={() => transfer(transition)}
                  >
                    Take
                  </button>
                </>
              ) : (
                <button
                  disabled={!obsConnected || !obsReady}
                  onClick={() =>
                    void executeTransition().catch(() => setTransitionNotice("OBS unavailable"))
                  }
                >
                  Execute OBS
                </button>
              )}
            </div>
            {transitionNotice && <small>{transitionNotice}</small>}
          </div>
        </aside>
      </section>
      <footer className="studio-status-bar">
        {outputMessage && <span role="status">{outputMessage}</span>}
        <span>
          Mode <b>{operatingMode === "local" ? "Local Studio" : "OBS"}</b>
        </span>
        <span>
          OBS <b>{obsConnected ? "Connected" : "Disconnected"}</b>
        </span>
        <span>
          Stream <b>{health.streaming === null ? "—" : health.streaming ? "On" : "Off"}</b>
        </span>
        <span>
          Record <b>{health.recording === null ? "—" : health.recording ? "On" : "Off"}</b>
        </span>
        <span>
          FPS <b>—</b>
        </span>
        <span>
          Bitrate <b>—</b>
        </span>
        <span>
          Dropped <b>—</b>
        </span>
        <span>
          Canvas <b>{resolution}</b>
        </span>
      </footer>
    </div>
  )
}

function PreviewCanvas({
  events,
  safeArea,
  connected,
  error,
  mode,
  localScene,
  onCreateScene,
  selectedSource,
  onSourceSelect,
  onSourceChange,
  onGesture,
}: {
  events?: ReturnType<typeof useLive>["events"]
  safeArea: boolean
  connected: boolean
  error: string
  mode: "local" | "obs"
  localScene?: LocalScene
  onCreateScene: () => void
  selectedSource: string
  onSourceSelect: (id: string) => void
  onGesture?: (active: boolean) => void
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
            style={
              {
                "--ratio": (localScene.width ?? 1920) / (localScene.height ?? 1080),
                aspectRatio: (localScene.width ?? 1920) + "/" + (localScene.height ?? 1080),
              } as React.CSSProperties
            }
            onPointerMove={(event) => {
              if (!interaction) return
              const rect = interaction.rect
              const dx = ((event.clientX - interaction.startClientX) / rect.width) * 100
              const dy = ((event.clientY - interaction.startClientY) / rect.height) * 100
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
                if (handle.includes("w")) {
                  width = Math.max(2, interaction.sourceWidth - dx)
                  x = interaction.sourceX + dx
                }
                if (handle.includes("n")) {
                  height = Math.max(2, interaction.sourceHeight - dy)
                  y = interaction.sourceY + dy
                }
                onSourceChange(interaction.sourceId, {
                  x: Math.max(0, x),
                  y: Math.max(0, y),
                  width: Math.min(100 - x, width),
                  height: Math.min(100 - y, height),
                })
              } else {
                const artRect = rect
                const centerX =
                  artRect.left + ((interaction.sourceX + interaction.sourceWidth / 2) / 100) * artRect.width
                const centerY =
                  artRect.top +
                  ((interaction.sourceY + interaction.sourceHeight / 2) / 100) * artRect.height
                const startAngle = Math.atan2(
                  interaction.startClientY - centerY,
                  interaction.startClientX - centerX,
                )
                const angle = Math.atan2(event.clientY - centerY, event.clientX - centerX)
                const degrees = interaction.rotation + ((angle - startAngle) * 180) / Math.PI
                onSourceChange(interaction.sourceId, { rotation: Math.round(degrees) })
              }
            }}
            onPointerUp={(event) => {
              if (interaction) {
                try {
                  event.currentTarget.releasePointerCapture(event.pointerId)
                } catch {}
                setInteraction(undefined)
                onGesture?.(false)
              }
            }}
            onPointerCancel={() => {
              setInteraction(undefined)
              onGesture?.(false)
            }}
          >
            {localScene.sources
              .filter((source) => source.visible)
              .map((source) => (
                <div
                  key={source.id}
                  className={`local-source local-source-${source.type}${selectedSource === source.id ? " selected" : ""}`}
                  style={{
                    left: `${source.x}%`,
                    top: `${source.y}%`,
                    width: `${source.width}%`,
                    height: `${source.height}%`,
                    opacity: (source.opacity ?? 100) / 100,
                    transform: `rotate(${source.rotation ?? 0}deg)`,
                  }}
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
                    onGesture?.(true)
                    setInteraction({
                      kind: "move",
                      sourceId: source.id,
                      startClientX: event.clientX,
                      startClientY: event.clientY,
                      rect,
                      sourceX: source.x,
                      sourceY: source.y,
                      sourceWidth: source.width,
                      sourceHeight: source.height,
                      rotation: source.rotation || 0,
                    })
                  }}
                >
                  {selectedSource === source.id && !source.locked && (
                    <>
                      {["nw", "n", "ne", "w", "e", "sw", "s", "se"].map((handle) => (
                        <i
                          key={handle}
                          className={`canvas-resize-handle handle-${handle}`}
                          onPointerDown={(event) => {
                            event.preventDefault()
                            event.stopPropagation()
                            const art = event.currentTarget.parentElement?.parentElement
                            if (!art) return
                            art.setPointerCapture(event.pointerId)
                            onGesture?.(true)
                            setInteraction({
                              kind: "resize",
                              sourceId: source.id,
                              handle,
                              startClientX: event.clientX,
                              startClientY: event.clientY,
                              rect: art.getBoundingClientRect(),
                              sourceX: source.x,
                              sourceY: source.y,
                              sourceWidth: source.width,
                              sourceHeight: source.height,
                              rotation: source.rotation || 0,
                            })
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
                          onGesture?.(true)
                          setInteraction({
                            kind: "rotate",
                            sourceId: source.id,
                            startClientX: event.clientX,
                            startClientY: event.clientY,
                            rect: art.getBoundingClientRect(),
                            sourceX: source.x,
                            sourceY: source.y,
                            sourceWidth: source.width,
                            sourceHeight: source.height,
                            rotation: source.rotation || 0,
                          })
                        }}
                      />
                    </>
                  )}
                  <div
                    className="source-content-viewport"
                    style={{
                      position: "relative",
                      width: "100%",
                      height: "100%",
                      minWidth: 0,
                      minHeight: 0,
                      boxSizing: "border-box",
                      overflow: "hidden",
                    }}
                  >
                    {source.type === "text" ? (
                      <span
                        style={{
                          fontSize: `${source.fontSize || 32}px`,
                          color: source.color || "#ffffff",
                          fontFamily: source.fontFamily || "Inter",
                        }}
                      >
                        {source.text || source.name}
                      </span>
                    ) : source.type === "camera" || source.type === "screen" ? (
                      <CaptureInput kind={source.type} />
                    ) : source.type === "image" ? (
                      source.mediaUrl ? (
                        <img
                          src={source.mediaUrl}
                          alt={source.name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            pointerEvents: "none",
                          }}
                        />
                      ) : (
                        <span>Image: {source.name}</span>
                      )
                    ) : source.type === "video" ? (
                      source.mediaUrl ? (
                        <video
                          src={source.mediaUrl}
                          autoPlay
                          loop
                          muted
                          playsInline
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            pointerEvents: "none",
                          }}
                        />
                      ) : (
                        <span>Video: {source.name}</span>
                      )
                    ) : source.type === "widget" ? (
                      events ? (
                        <LiveGraphic layer={source as Layer} events={events} />
                      ) : (
                        <WidgetRenderer
                          kind={(source.widgetKind || "alert") as WidgetKind}
                          config={source.widgetConfig}
                          mode="editor"
                        />
                      )
                    ) : source.type === "browser" ? (
                      <iframe
                        title={source.name}
                        sandbox="allow-scripts"
                        src={source.mediaUrl}
                        style={{ height: "100%", width: "100%", border: 0, pointerEvents: "none" }}
                      />
                    ) : source.type === "audio" ? (
                      <audio
                        controls
                        src={source.mediaUrl}
                        onPointerDown={(event) => event.stopPropagation()}
                      />
                    ) : source.type === "shape" ? (
                      <div style={{ width: "100%", height: "100%", background: source.color }} />
                    ) : source.type === "overlay" ? (
                      <span>Overlay: {source.overlayId || "No project"}</span>
                    ) : (
                      source.name
                    )}
                  </div>
                </div>
              ))}
            {safeArea && (
              <div className="safe-area">
                <span>Action-safe area</span>
              </div>
            )}
          </div>
        ) : (
          <div className="preview-state">
            <Monitor size={24} />
            <b>No local scene</b>
            <button type="button" className="scene-create" onClick={onCreateScene}>
              Create scene
            </button>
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
        <div className="preview-obs-state">
          OBS connected · preview frames require supported OBS preview transport
        </div>
        {safeArea && (
          <div className="safe-area">
            <span>Action-safe area</span>
          </div>
        )}
      </div>
    </div>
  )
}

function LocalProperties({
  source,
  onChange,
  canvasWidth,
  canvasHeight,
}: {
  canvasWidth: number
  canvasHeight: number
  source?: LocalSource
  onChange: (patch: Partial<LocalSource>) => void
}) {
  const [mediaItems, setMediaItems] = useState<
    { id: string; name: string; url: string; kind: "image" | "video" }[]
  >([])
  const [savedOverlays, setSavedOverlays] = useState<{ id: string; name: string }[]>([])
  const [mediaStatus, setMediaStatus] = useState<string>("")

  useEffect(() => {
    if (!source) return
    if (source.type === "image" || source.type === "video") {
      fetch("/api/media")
        .then(async (r) => {
          if (!r.ok) return
          const data = await r.json()
          if (Array.isArray(data.media)) setMediaItems(data.media)
        })
        .catch(() => undefined)
    }
    if (source.type === "overlay") {
      fetch("/api/saved-overlays")
        .then(async (r) => {
          if (!r.ok) return
          const data = await r.json()
          if (Array.isArray(data["saved-overlays"])) setSavedOverlays(data["saved-overlays"])
        })
        .catch(() => undefined)
    }
  }, [source?.type])

  async function saveCurrentMedia() {
    if (!source?.mediaUrl?.trim()) return
    const next = [
      ...mediaItems,
      {
        id: `med_${Date.now()}`,
        name: source.name,
        url: source.mediaUrl.trim(),
        kind: source.type === "video" ? ("video" as const) : ("image" as const),
      },
    ]
    const r = await fetch("/api/media", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...dashboardHeaders() },
      body: JSON.stringify(next),
    })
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
    const r = await fetch("/api/saved-overlays", {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...dashboardHeaders() },
      body: JSON.stringify(next),
    })
    if (r.ok) {
      setSavedOverlays(next)
      setMediaStatus("Saved to Overlays")
    }
  }

  if (source?.locked)
    return (
      <div className="context-empty">
        <b>{source.name} · Locked</b>
        <span>Unlock in Sources to edit properties.</span>
      </div>
    )
  if (!source)
    return (
      <div className="context-empty">
        <b>No source selected</b>
        <span>Select a source to edit its properties.</span>
      </div>
    )
  return (
    <div className="properties-panel">
      {source.widgetKind && (
        <div className="signal sg-inspect">
          <small>Editing this copy</small>
          <Controls
            kind={source.widgetKind as WidgetKind}
            config={source.widgetConfig ?? defaultWidgetConfig}
            patch={(p) =>
              onChange({
                widgetConfig: { ...defaultWidgetConfig, ...source.widgetConfig, ...p },
                instanceId: undefined,
              })
            }
          />
        </div>
      )}
      <label>
        Name
        <input value={source.name} onChange={(event) => onChange({ name: event.target.value })} />
      </label>
      <label>
        Position X
        <input
          type="number"
          value={Math.round((source.x / 100) * canvasWidth)}
          onChange={(event) => onChange({ x: (Number(event.target.value) / canvasWidth) * 100 })}
        />
      </label>
      <label>
        Position Y
        <input
          type="number"
          value={Math.round((source.y / 100) * canvasHeight)}
          onChange={(event) => onChange({ y: (Number(event.target.value) / canvasHeight) * 100 })}
        />
      </label>
      <label>
        Width
        <input
          type="number"
          min={1}
          value={Math.round((source.width / 100) * canvasWidth)}
          onChange={(event) =>
            onChange({ width: (Math.max(1, Number(event.target.value)) / canvasWidth) * 100 })
          }
        />
      </label>
      <label>
        Height
        <input
          type="number"
          min={1}
          value={Math.round((source.height / 100) * canvasHeight)}
          onChange={(event) =>
            onChange({ height: (Math.max(1, Number(event.target.value)) / canvasHeight) * 100 })
          }
        />
      </label>
      <label>
        Opacity
        <input
          type="range"
          min={0}
          max={100}
          value={source.opacity ?? 100}
          onChange={(event) => onChange({ opacity: Number(event.target.value) })}
        />
      </label>
      <label>
        Rotation
        <input
          type="number"
          value={source.rotation ?? 0}
          onChange={(event) => onChange({ rotation: Number(event.target.value) })}
        />
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={source.visible}
          onChange={(event) => onChange({ visible: event.target.checked })}
        />{" "}
        Visible
      </label>
      {source.type === "text" && (
        <>
          <label>
            Text
            <textarea
              value={source.text || ""}
              onChange={(event) => onChange({ text: event.target.value })}
            />
          </label>
          <label>
            Font size
            <input
              type="number"
              min={8}
              value={source.fontSize || 32}
              onChange={(event) => onChange({ fontSize: Number(event.target.value) })}
            />
          </label>
          <label>
            Text color
            <input
              type="color"
              value={source.color || "#ffffff"}
              onChange={(event) => onChange({ color: event.target.value })}
            />
          </label>
        </>
      )}
      {(source.type === "image" || source.type === "video") && (
        <>
          <label>
            Media URL
            <input
              type="url"
              placeholder="https://..."
              value={source.mediaUrl || ""}
              onChange={(event) => onChange({ mediaUrl: event.target.value })}
            />
          </label>
          <button type="button" className="scene-create" onClick={() => void saveCurrentMedia()}>
            Save to Media Library
          </button>
          {mediaItems
            .filter((item) => item.kind === source.type)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                className="canvas-tool"
                onClick={() => onChange({ mediaUrl: item.url, name: item.name })}
              >
                Use: {item.name}
              </button>
            ))}
        </>
      )}
      {source.type === "overlay" && (
        <>
          <label>
            Overlay ID
            <input
              value={source.overlayId || ""}
              onChange={(event) => onChange({ overlayId: event.target.value })}
            />
          </label>
          <button type="button" className="scene-create" onClick={() => void saveCurrentOverlay()}>
            Save Overlay
          </button>
          {savedOverlays.map((item) => (
            <button
              key={item.id}
              type="button"
              className="canvas-tool"
              onClick={() => onChange({ overlayId: item.id, name: item.name })}
            >
              Use: {item.name}
            </button>
          ))}
        </>
      )}
      {mediaStatus && <small>{mediaStatus}</small>}
    </div>
  )
}
