import {
  Bell,
  ChevronDown,
  Dot,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Mic2,
  Monitor,
  Plus,
  Radio,
  Settings,
  Smartphone,
  Volume2,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import "./studio-layout.css"

type LayoutPreference = {
  leftDockWidth: number
  rightDockWidth: number
  rightDockTab: "performance" | "chat" | "events" | "properties"
  leftCollapsed: boolean
  rightCollapsed: boolean
}

const DEFAULT_LAYOUT: LayoutPreference = {
  leftDockWidth: 280,
  rightDockWidth: 280,
  rightDockTab: "properties",
  leftCollapsed: false,
  rightCollapsed: false,
}

interface SceneSource {
  id: string
  name: string
  visible: boolean
  locked: boolean
}

interface Scene {
  id: string
  name: string
  sources: SceneSource[]
}

interface WorkspaceState {
  scenes: Scene[]
  selectedSceneId: string
  selectedSourceId: string
}

function TopBar({ layout, onSettingsClick }: { layout: LayoutPreference; onSettingsClick: () => void }) {
  const [liveTitle, setLiveTitle] = useState("Untitled Stream")
  const [editingTitle, setEditingTitle] = useState(false)
  const [notificationCount, setNotificationCount] = useState(0)

  return (
    <header className="studio-topbar">
      <div className="studio-topbar-left">
        <div className="studio-logo">
          <Radio size={16} />
          <span>Tikwiwid</span>
        </div>

        <div className="studio-toolbar-divider" />

        <div className="studio-dropdown">
          <button type="button" className="studio-dropdown-trigger">
            <span className="studio-dropdown-label">Workspace</span>
            <ChevronDown size={14} />
          </button>
        </div>

        <div className="studio-dropdown">
          <button type="button" className="studio-dropdown-trigger">
            <span className="studio-dropdown-label">Studio Mode</span>
            <ChevronDown size={14} />
          </button>
        </div>

        <div className="studio-toolbar-divider" />

        {editingTitle ? (
          <input
            type="text"
            className="studio-title-input"
            value={liveTitle}
            onChange={(e) => setLiveTitle(e.target.value)}
            onBlur={() => setEditingTitle(false)}
            onKeyDown={(e) => e.key === "Enter" && setEditingTitle(false)}
            autoFocus
          />
        ) : (
          <button
            type="button"
            className="studio-title-button"
            onClick={() => setEditingTitle(true)}
            title="Click to edit stream title"
          >
            {liveTitle}
          </button>
        )}

        <span className="studio-category">Gaming</span>

        <div className="studio-toolbar-divider" />

        <div className="studio-connection-indicator">
          <Dot size={8} className="studio-status-dot online" />
          <span>Platform</span>
        </div>

        <div className="studio-connection-indicator">
          <Dot size={8} className="studio-status-dot" />
          <span>OBS</span>
        </div>
      </div>

      <div className="studio-topbar-right">
        <button
          type="button"
          className="studio-icon-button"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell size={16} />
          {notificationCount > 0 && (
            <span className="studio-notification-badge">{notificationCount}</span>
          )}
        </button>

        <button
          type="button"
          className="studio-icon-button"
          title="Settings"
          aria-label="Settings"
          onClick={onSettingsClick}
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  )
}

function LeftDock({
  collapsed,
  onCollapse,
  workspace,
  selectedSceneId,
  selectedSourceId,
  onSceneSelect,
  onSourceSelect,
  onSceneAdd,
  onSourceAdd,
  onSourceVisibilityToggle,
  onSourceLockToggle,
}: {
  collapsed: boolean
  onCollapse: (collapsed: boolean) => void
  workspace: WorkspaceState
  selectedSceneId: string
  selectedSourceId: string
  onSceneSelect: (id: string) => void
  onSourceSelect: (id: string) => void
  onSceneAdd: () => void
  onSourceAdd: () => void
  onSourceVisibilityToggle: (sourceId: string) => void
  onSourceLockToggle: (sourceId: string) => void
}) {
  const [orientation, setOrientation] = useState<"landscape" | "portrait">("landscape")

  if (collapsed) {
    return (
      <aside className="studio-left-dock studio-dock-collapsed">
        <button
          type="button"
          className="studio-dock-toggle"
          onClick={() => onCollapse(false)}
          title="Expand left dock"
          aria-label="Expand left dock"
        >
          ◀
        </button>
      </aside>
    )
  }

  return (
    <aside className="studio-left-dock">
      <div className="studio-dock-header">
        <div className="studio-orientation-toggle">
          <button
            type="button"
            className={`studio-orientation-button ${orientation === "landscape" ? "active" : ""}`}
            title="Landscape"
            onClick={() => setOrientation("landscape")}
          >
            <Monitor size={14} />
          </button>
          <button
            type="button"
            className={`studio-orientation-button ${orientation === "portrait" ? "active" : ""}`}
            title="Portrait"
            onClick={() => setOrientation("portrait")}
          >
            <Smartphone size={14} />
          </button>
        </div>
        <button
          type="button"
          className="studio-dock-toggle"
          onClick={() => onCollapse(true)}
          title="Collapse left dock"
          aria-label="Collapse left dock"
        >
          ▶
        </button>
      </div>

      <div className="studio-dock-section">
        <div className="studio-section-label">Scenes</div>
        <div className="studio-scene-selector">
          <button type="button" className="studio-dropdown-trigger">
            <span>Scene Collection 1</span>
            <ChevronDown size={12} />
          </button>
        </div>

        <div className="studio-list">
          {workspace.scenes.length === 0 ? (
            <div className="studio-empty-state">No scenes</div>
          ) : (
            workspace.scenes.map((scene) => (
              <button
                key={scene.id}
                type="button"
                className={`studio-list-item ${selectedSceneId === scene.id ? "active" : ""}`}
                onClick={() => onSceneSelect(scene.id)}
              >
                <span className="studio-list-item-name">{scene.name}</span>
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          className="studio-add-button"
          onClick={onSceneAdd}
          title="Add scene"
        >
          <Plus size={14} />
          <span>Add scene</span>
        </button>
      </div>

      <div className="studio-dock-section">
        <div className="studio-section-label">Sources</div>

        <div className="studio-list">
          {selectedSceneId && workspace.scenes.find((s) => s.id === selectedSceneId)?.sources.length === 0 ? (
            <div className="studio-empty-state">No sources</div>
          ) : (
            workspace.scenes
              .find((s) => s.id === selectedSceneId)
              ?.sources.map((source) => (
                <div key={source.id} className={`studio-list-item-group ${selectedSourceId === source.id ? "active" : ""}`}>
                  <button
                    type="button"
                    className="studio-list-item"
                    onClick={() => onSourceSelect(source.id)}
                  >
                    <span className="studio-list-item-name">{source.name}</span>
                  </button>
                  <button
                    type="button"
                    className="studio-list-item-action"
                    onClick={() => onSourceVisibilityToggle(source.id)}
                    title={source.visible ? "Hide" : "Show"}
                  >
                    {source.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                  <button
                    type="button"
                    className="studio-list-item-action"
                    onClick={() => onSourceLockToggle(source.id)}
                    title={source.locked ? "Unlock" : "Lock"}
                  >
                    {source.locked ? <Lock size={12} /> : <LockOpen size={12} />}
                  </button>
                </div>
              ))
          )}
        </div>

        <button
          type="button"
          className="studio-add-button"
          onClick={onSourceAdd}
          title="Add source"
        >
          <Plus size={14} />
          <span>Add source</span>
        </button>
      </div>
    </aside>
  )
}

function CenterCanvas({
  workspace,
  selectedSceneId,
  selectedSourceId,
  onSourceSelect,
}: {
  workspace: WorkspaceState
  selectedSceneId: string
  selectedSourceId: string
  onSourceSelect: (id: string) => void
}) {
  const [zoom, setZoom] = useState(100)
  const canvasRef = useRef<HTMLDivElement>(null)

  const selectedScene = workspace.scenes.find((s) => s.id === selectedSceneId)

  return (
    <div className="studio-center-canvas">
      <div className="studio-canvas-toolbar">
        <div className="studio-canvas-zoom">
          <button
            type="button"
            className="studio-canvas-zoom-button"
            onClick={() => setZoom(Math.max(10, zoom - 10))}
            title="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="studio-canvas-zoom-label">{zoom}%</span>
          <button
            type="button"
            className="studio-canvas-zoom-button"
            onClick={() => setZoom(Math.min(200, zoom + 10))}
            title="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
          <div className="studio-canvas-zoom-divider" />
          <button
            type="button"
            className="studio-canvas-zoom-button"
            onClick={() => setZoom(100)}
            title="Fit to view"
          >
            Fit
          </button>
        </div>
      </div>

      <div
        className="studio-canvas-viewport"
        ref={canvasRef}
        onClick={() => onSourceSelect("")}
      >
        <div
          className="studio-canvas-scene"
          style={{
            transform: `scale(${zoom / 100})`,
            transformOrigin: "top left",
          }}
        >
          {selectedScene ? (
            <>
              <div className="studio-canvas-background">
                <div className="studio-canvas-safe-area" />
              </div>
              {selectedScene.sources.map((source) => (
                <div
                  key={source.id}
                  className={`studio-canvas-source ${selectedSourceId === source.id ? "selected" : ""} ${source.locked ? "locked" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onSourceSelect(source.id)
                  }}
                  style={{
                    opacity: source.visible ? 1 : 0.5,
                  }}
                >
                  <div className="studio-source-content">{source.name}</div>
                  {selectedSourceId === source.id && (
                    <div className="studio-source-handles">
                      {["nw", "n", "ne", "w", "e", "sw", "s", "se"].map((handle) => (
                        <div key={handle} className={`studio-resize-handle handle-${handle}`} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </>
          ) : (
            <div className="studio-canvas-empty">
              <span>Select a scene</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function RightDock({
  collapsed,
  onCollapse,
  currentTab,
  onTabChange,
  selectedSourceId,
}: {
  collapsed: boolean
  onCollapse: (collapsed: boolean) => void
  currentTab: "performance" | "chat" | "events" | "properties"
  onTabChange: (tab: "performance" | "chat" | "events" | "properties") => void
  selectedSourceId: string
}) {
  if (collapsed) {
    return (
      <aside className="studio-right-dock studio-dock-collapsed">
        <button
          type="button"
          className="studio-dock-toggle"
          onClick={() => onCollapse(false)}
          title="Expand right dock"
          aria-label="Expand right dock"
        >
          ◀
        </button>
      </aside>
    )
  }

  return (
    <aside className="studio-right-dock">
      <div className="studio-tabs">
        <button
          type="button"
          className={`studio-tab ${currentTab === "performance" ? "active" : ""}`}
          onClick={() => onTabChange("performance")}
        >
          Performance
        </button>
        <button
          type="button"
          className={`studio-tab ${currentTab === "chat" ? "active" : ""}`}
          onClick={() => onTabChange("chat")}
        >
          Chat
        </button>
        <button
          type="button"
          className={`studio-tab ${currentTab === "events" ? "active" : ""}`}
          onClick={() => onTabChange("events")}
        >
          Events
        </button>
        <button
          type="button"
          className={`studio-tab ${currentTab === "properties" ? "active" : ""}`}
          onClick={() => onTabChange("properties")}
        >
          Properties
        </button>
      </div>

      <div className="studio-tab-content">
        {currentTab === "performance" && (
          <div className="studio-performance-metrics">
            <div className="studio-metric">
              <div className="studio-metric-label">CPU</div>
              <div className="studio-metric-value">--</div>
            </div>
            <div className="studio-metric">
              <div className="studio-metric-label">Memory</div>
              <div className="studio-metric-value">--</div>
            </div>
            <div className="studio-metric">
              <div className="studio-metric-label">Bitrate</div>
              <div className="studio-metric-value">--</div>
            </div>
            <div className="studio-metric">
              <div className="studio-metric-label">FPS</div>
              <div className="studio-metric-value">--</div>
            </div>
            <div className="studio-metric">
              <div className="studio-metric-label">Dropped</div>
              <div className="studio-metric-value">--</div>
            </div>
          </div>
        )}

        {currentTab === "chat" && (
          <div className="studio-chat-container">
            <div className="studio-empty-state">No chat messages</div>
          </div>
        )}

        {currentTab === "events" && (
          <div className="studio-events-container">
            <div className="studio-empty-state">No events</div>
          </div>
        )}

        {currentTab === "properties" && (
          <div className="studio-properties-container">
            {selectedSourceId ? (
              <div className="studio-properties-form">
                <div className="studio-property">
                  <label className="studio-property-label">Source Name</label>
                  <input type="text" className="studio-property-input" placeholder="Name" />
                </div>
                <div className="studio-property">
                  <label className="studio-property-label">Position</label>
                  <div className="studio-property-row">
                    <input type="number" className="studio-property-input studio-property-small" placeholder="X" />
                    <input type="number" className="studio-property-input studio-property-small" placeholder="Y" />
                  </div>
                </div>
                <div className="studio-property">
                  <label className="studio-property-label">Size</label>
                  <div className="studio-property-row">
                    <input type="number" className="studio-property-input studio-property-small" placeholder="W" />
                    <input type="number" className="studio-property-input studio-property-small" placeholder="H" />
                  </div>
                </div>
              </div>
            ) : (
              <div className="studio-empty-state">Select a source to edit properties</div>
            )}
          </div>
        )}
      </div>

      <button
        type="button"
        className="studio-dock-toggle"
        onClick={() => onCollapse(true)}
        title="Collapse right dock"
        aria-label="Collapse right dock"
        style={{ position: "absolute", top: 8, right: 8 }}
      >
        ▶
      </button>
    </aside>
  )
}

function BottomControlBar({
  health,
  onGoLive,
  onStopLive,
}: {
  health: { streaming: boolean; recording: boolean }
  onGoLive: () => void
  onStopLive: () => void
}) {
  const [micLevel, setMicLevel] = useState(75)
  const [desktopLevel, setDesktopLevel] = useState(60)

  return (
    <div className="studio-bottom-controls">
      <div className="studio-controls-left">
        <div className="studio-audio-control">
          <Mic2 size={14} />
          <input
            type="range"
            min={0}
            max={100}
            value={micLevel}
            onChange={(e) => setMicLevel(Number(e.target.value))}
            className="studio-audio-slider"
            title="Microphone level"
          />
          <span className="studio-audio-level">{micLevel}%</span>
          <button type="button" className="studio-audio-mute" title="Mute microphone">
            M
          </button>
        </div>

        <div className="studio-audio-control">
          <Volume2 size={14} />
          <input
            type="range"
            min={0}
            max={100}
            value={desktopLevel}
            onChange={(e) => setDesktopLevel(Number(e.target.value))}
            className="studio-audio-slider"
            title="Desktop audio level"
          />
          <span className="studio-audio-level">{desktopLevel}%</span>
          <button type="button" className="studio-audio-mute" title="Mute desktop audio">
            M
          </button>
        </div>

        <div className="studio-controls-divider" />

        <button type="button" className="studio-control-button" title="Open mixer">
          Mixer
        </button>

        <button type="button" className="studio-control-button" title="Start recording">
          Record
        </button>

        <button type="button" className="studio-dropdown-compact">
          <span>Fade</span>
          <ChevronDown size={12} />
        </button>
      </div>

      <div className="studio-controls-right">
        <button type="button" className="studio-control-button" title="Virtual camera">
          Camera
        </button>

        {health.streaming ? (
          <button type="button" className="studio-button-stop" onClick={onStopLive} title="Stop stream">
            Stop Live
          </button>
        ) : (
          <button type="button" className="studio-button-primary" onClick={onGoLive} title="Start stream">
            Go Live
          </button>
        )}
      </div>
    </div>
  )
}

function BottomStatusBar({
  health,
}: {
  health: { streaming: boolean; recording: boolean; recordingDuration?: string; streamDuration?: string }
}) {
  return (
    <div className="studio-status-bar">
      <div className="studio-status-item">
        <span className="studio-status-label">CPU</span>
        <span className="studio-status-value">--</span>
      </div>
      <div className="studio-status-item">
        <span className="studio-status-label">Memory</span>
        <span className="studio-status-value">--</span>
      </div>
      {health.streaming && (
        <>
          <div className="studio-status-item">
            <span className="studio-status-label">Bitrate</span>
            <span className="studio-status-value">--</span>
          </div>
          <div className="studio-status-item">
            <span className="studio-status-label">FPS</span>
            <span className="studio-status-value">--</span>
          </div>
          <div className="studio-status-item">
            <span className="studio-status-label">Dropped</span>
            <span className="studio-status-value">--</span>
          </div>
          <div className="studio-status-item">
            <span className="studio-status-label">Live</span>
            <span className="studio-status-value">{health.streamDuration || "00:00:00"}</span>
          </div>
        </>
      )}
      {health.recording && (
        <div className="studio-status-item">
          <span className="studio-status-label">Recording</span>
          <span className="studio-status-value">{health.recordingDuration || "00:00:00"}</span>
        </div>
      )}
    </div>
  )
}

export function Studio() {
  const [workspace, setWorkspace] = useState<WorkspaceState>({
    scenes: [],
    selectedSceneId: "",
    selectedSourceId: "",
  })

  const [layout, setLayout] = useState<LayoutPreference>(() => {
    const stored = localStorage.getItem("studio-layout")
    if (stored) {
      try {
        return { ...DEFAULT_LAYOUT, ...JSON.parse(stored) }
      } catch {
        return DEFAULT_LAYOUT
      }
    }
    return DEFAULT_LAYOUT
  })

  const [health, setHealth] = useState({
    streaming: false,
    recording: false,
  })

  useEffect(() => {
    localStorage.setItem("studio-layout", JSON.stringify(layout))
  }, [layout])

  const handleSceneAdd = () => {
    const newScene: Scene = {
      id: crypto.randomUUID(),
      name: `Scene ${workspace.scenes.length + 1}`,
      sources: [],
    }
    setWorkspace((prev) => ({
      ...prev,
      scenes: [...prev.scenes, newScene],
      selectedSceneId: newScene.id,
    }))
  }

  const handleSourceAdd = () => {
    setWorkspace((prev) => {
      const scene = prev.scenes.find((s) => s.id === prev.selectedSceneId)
      if (!scene) return prev
      const newSource: SceneSource = {
        id: crypto.randomUUID(),
        name: `Source ${scene.sources.length + 1}`,
        visible: true,
        locked: false,
      }
      return {
        ...prev,
        scenes: prev.scenes.map((s) =>
          s.id === prev.selectedSceneId
            ? { ...s, sources: [...s.sources, newSource] }
            : s
        ),
        selectedSourceId: newSource.id,
      }
    })
  }

  const handleSourceVisibilityToggle = (sourceId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.id === prev.selectedSceneId
          ? {
              ...scene,
              sources: scene.sources.map((source) =>
                source.id === sourceId
                  ? { ...source, visible: !source.visible }
                  : source
              ),
            }
          : scene
      ),
    }))
  }

  const handleSourceLockToggle = (sourceId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      scenes: prev.scenes.map((scene) =>
        scene.id === prev.selectedSceneId
          ? {
              ...scene,
              sources: scene.sources.map((source) =>
                source.id === sourceId
                  ? { ...source, locked: !source.locked }
                  : source
              ),
            }
          : scene
      ),
    }))
  }

  return (
    <div className="studio-workspace">
      <TopBar layout={layout} onSettingsClick={() => {}} />

      <div className="studio-main-content">
        <LeftDock
          collapsed={layout.leftCollapsed}
          onCollapse={(collapsed) =>
            setLayout((prev) => ({ ...prev, leftCollapsed: collapsed }))
          }
          workspace={workspace}
          selectedSceneId={workspace.selectedSceneId}
          selectedSourceId={workspace.selectedSourceId}
          onSceneSelect={(id) =>
            setWorkspace((prev) => ({
              ...prev,
              selectedSceneId: id,
              selectedSourceId: "",
            }))
          }
          onSourceSelect={(id) =>
            setWorkspace((prev) => ({
              ...prev,
              selectedSourceId: id,
            }))
          }
          onSceneAdd={handleSceneAdd}
          onSourceAdd={handleSourceAdd}
          onSourceVisibilityToggle={handleSourceVisibilityToggle}
          onSourceLockToggle={handleSourceLockToggle}
        />

        <CenterCanvas
          workspace={workspace}
          selectedSceneId={workspace.selectedSceneId}
          selectedSourceId={workspace.selectedSourceId}
          onSourceSelect={(id) =>
            setWorkspace((prev) => ({
              ...prev,
              selectedSourceId: id,
            }))
          }
        />

        <RightDock
          collapsed={layout.rightCollapsed}
          onCollapse={(collapsed) =>
            setLayout((prev) => ({ ...prev, rightCollapsed: collapsed }))
          }
          currentTab={layout.rightDockTab}
          onTabChange={(tab) =>
            setLayout((prev) => ({ ...prev, rightDockTab: tab }))
          }
          selectedSourceId={workspace.selectedSourceId}
        />
      </div>

      <BottomControlBar
        health={health}
        onGoLive={() => setHealth((prev) => ({ ...prev, streaming: true }))}
        onStopLive={() => setHealth((prev) => ({ ...prev, streaming: false }))}
      />

      <BottomStatusBar health={health} />
    </div>
  )
}
