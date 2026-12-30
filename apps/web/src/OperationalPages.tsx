import type { AppEvent } from "@tikwiwid/shared"
import { eventLabel, fetchEvents } from "./lib/events"
import { AudioMixer } from "./AudioMixer"
import { ActivityFeed } from "./ActivityFeed"
import { useLive } from "./signal/Live"
import { setDashboardKey } from "./studioSettings"
import { parseStudio } from "./studioRecovery"
import { LayerContent, layerStyle } from "./signal/Graphic"
import type { Scene } from "./signal/model"
import { meta } from "./widgetCatalog"
import { MediaAssets } from "./MediaAssets"
import { readSettings, updateSettings, saveSetting } from "./studioSettings"
import { useEffect, useMemo, useRef, useState } from "react"
import type { Dispatch, SetStateAction } from "react"
import { Pause, Play, Plus, Search, SkipForward, Trash2 } from "lucide-react"
import "./operational.css"

async function loadModuleState(key: string): Promise<any> {
  const result = { settings: await readSettings() }
  const value = result.settings?.[key]
  if (key === "studio_local_state") return parseStudio<Scene>(value)
  if (value === undefined) return undefined
  return JSON.parse(value)
}

async function saveModuleState(key: string, value: unknown) {
  await saveSetting(key, JSON.stringify(value))
}

function usePersistedState<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>, boolean, string] {
  const [value, setValue] = useState(initial)
  const baseline = useRef(initial)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let active = true
    void loadModuleState(key)
      .then((stored) => {
        if (!active) return
        if (stored !== undefined) {
          baseline.current = stored
          setValue(stored)
        }
        setLoaded(true)
      })
      .catch(() => {
        if (active) setError("Unable to load. Check API access in Settings.")
      })
    return () => {
      active = false
    }
  }, [key])
  useEffect(() => {
    if (!loaded || baseline.current === value) return
    baseline.current = value
    void saveModuleState(key, value)
      .then(() => setError(""))
      .catch(() => setError("Changes could not be saved"))
  }, [key, loaded, value])
  return [value, loaded ? setValue : () => {}, loaded, error]
}

type OperationalPage =
  "Scenes" | "Audio Mixer" | "Stream Chat" | "Event Activity" | "Media Library" | "Analytics" | "Settings"

export function OperationalPage({ page }: { page: OperationalPage }) {
  if (page === "Scenes") return <ScenesPage />
  if (page === "Audio Mixer") return <MixerPage />
  if (page === "Stream Chat") return <ChatPage />
  if (page === "Event Activity") return <EventsPage />
  if (page === "Media Library") return <MediaPage />
  if (page === "Analytics") return <AnalyticsPage />
  return <SettingsPage />
}

function SceneMonitor({ scene }: { scene?: Scene }) {
  const monitor = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const width = scene?.width ?? 1920
  const height = scene?.height ?? 1080
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / width))
    observer.observe(monitor.current!)
    return () => observer.disconnect()
  }, [width])
  return (
    <>
      <div ref={monitor} className="scene-canvas sg-check" style={{ aspectRatio: width + "/" + height }}>
        {!scene || !scene.sources.length ? (
          <div className="ops-note">
            {scene ? "Add a source in Studio or Widget Library." : "Create your first scene to start."}
          </div>
        ) : (
          <div
            className="sg-scene-layer"
            style={{ width, height, transformOrigin: "top left", transform: "scale(" + scale + ")" }}
          >
            {scene.sources
              .filter((l) => l.visible)
              .map((layer, i) => (
                <div key={layer.id} style={layerStyle(layer, 0, i)}>
                  {["camera", "screen", "browser", "audio", "overlay"].includes(layer.type) ? (
                    <span style={{ fontSize: 32 }}>{layer.name}</span>
                  ) : (
                    <LayerContent layer={layer} index={i} time={0} test />
                  )}
                </div>
              ))}
          </div>
        )}
      </div>
      <small className="sg-stamp">
        TEST PREVIEW　/　{width} × {height}
      </small>
    </>
  )
}

function ScenesPage() {
  const [workspace, setWorkspace, loaded, error] = usePersistedState("studio_local_state", {
    scenes: [] as (Scene & { transition?: string })[],
    selectedScene: "",
  })
  const { scenes, selectedScene } = workspace
  const active = scenes.find((s) => s.id === selectedScene || s.name === selectedScene)
  const [name, setName] = useState("")
  const [search, setSearch] = useState("")

  if (!loaded) return <p role="status">{error || "Loading scenes…"}</p>
  const filtered = scenes.filter((s) =>
    (typeof s?.name === "string" ? s.name : "").toLowerCase().includes(search.toLowerCase()),
  )

  const addScene = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const next = { id: `scene_${Date.now()}`, name: trimmed, transition: "Fade", sources: [] }
    setWorkspace((current) => ({ scenes: [...current.scenes, next], selectedScene: next.id }))
    setName("")
  }

  return (
    <div className="ops-layout">
      <aside className="ops-list">
        <div className="ops-section-title">
          Scenes <span>{scenes.length}</span>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search scenes..." />
        {filtered.length === 0 && (
          <div className="ops-note">
            {scenes.length === 0 ? "No scenes created. Create your first scene." : "No matching scenes."}
          </div>
        )}
        {filtered.map((scene) => (
          <button
            type="button"
            key={scene.id}
            className={active?.id === scene.id ? "active" : ""}
            onClick={() => setWorkspace((current) => ({ ...current, selectedScene: scene.id }))}
          >
            {scene.name}
            <small>{scene.sources?.length ?? 0} sources</small>
          </button>
        ))}
        <form onSubmit={addScene}>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Scene name" />
          <button title="Add scene">
            <Plus size={15} />
          </button>
        </form>
      </aside>
      <section className="ops-main">
        <div className="ops-section-title">{active ? active.name : "No scene selected"}</div>
        <SceneMonitor scene={active} />
      </section>
      <aside className="ops-properties">
        <b>Scene properties</b>
        {error && <p role="alert">{error}</p>}
        {!active ? (
          <div className="ops-note">Select or create a scene to edit its properties.</div>
        ) : (
          <>
            <label>
              Name
              <input
                value={active.name}
                onChange={(event) => {
                  const nextName = event.target.value
                  setWorkspace((current) => ({
                    ...current,
                    scenes: current.scenes.map((item) =>
                      item.id === active.id ? { ...item, name: nextName } : item,
                    ),
                  }))
                }}
              />
            </label>
            <label>
              Canvas size
              <select
                value={String(active.width ?? 1920) + " × " + String(active.height ?? 1080)}
                onChange={(e) => {
                  const [width, height] = e.target.value.split(" × ").map(Number)
                  setWorkspace((w) => ({
                    ...w,
                    scenes: w.scenes.map((s) => (s.id === active.id ? { ...s, width, height } : s)),
                  }))
                }}
              >
                {Array.from(
                  new Set([
                    "1920 × 1080",
                    "1080 × 1920",
                    "1280 × 720",
                    "1080 × 1080",
                    String(active.width ?? 1920) + " × " + String(active.height ?? 1080),
                  ]),
                ).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {[-1, 1].map((step) => (
              <button
                key={step}
                disabled={!scenes[scenes.indexOf(active) + step]}
                onClick={() => {
                  const next = scenes.slice(),
                    i = next.indexOf(active)
                  next.splice(i, 1)
                  next.splice(i + step, 0, active)
                  setWorkspace({ ...workspace, scenes: next })
                }}
              >
                Move {step < 0 ? "up" : "down"}
              </button>
            ))}
            <label>
              Transition
              <select
                value={active.transition || "Fade"}
                onChange={(event) => {
                  const nextTransition = event.target.value
                  setWorkspace((current) => ({
                    ...current,
                    scenes: current.scenes.map((item) =>
                      item.id === active.id ? { ...item, transition: nextTransition } : item,
                    ),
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
                  sources: (active.sources || []).map((s) => ({
                    ...s,
                    id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  })),
                }
                setWorkspace((current) => ({ scenes: [...current.scenes, copy], selectedScene: copy.id }))
              }}
            >
              Duplicate scene
            </button>
            <button
              type="button"
              onClick={() => {
                setWorkspace((current) => {
                  const remaining = current.scenes.filter((item) => item.id !== active.id)
                  return { scenes: remaining, selectedScene: remaining[0]?.id || "" }
                })
              }}
            >
              <Trash2 size={14} />
              Delete scene
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

export function SavedSources() {
  const [workspace, setWorkspace] = usePersistedState("sources", {
    sources: [] as { id: string; name: string; type: string; opacity: number; status?: string }[],
    selected: "",
  })
  const { sources, selected } = workspace
  const [name, setName] = useState("")
  const [type, setType] = useState("image")
  const [widgetKind, setWidgetKind] = useState("alert")
  const [search, setSearch] = useState("")
  const normalizedSources = sources.filter(
    (s): s is { id: string; name: string; type: string; opacity: number; status?: string } =>
      !!s && typeof s === "object" && !Array.isArray(s) && typeof s.name === "string",
  )
  const filtered = normalizedSources.filter((s) => s.name.toLowerCase().includes(search.toLowerCase()))
  const active = normalizedSources.find((s) => s.id === selected) || normalizedSources[0]

  const addSource = (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const next = {
      id: `src_${Date.now()}`,
      name: trimmed,
      type,
      widgetKind: type === "widget" ? widgetKind : undefined,
      opacity: 100,
      status: "Unconfigured",
    }
    setWorkspace((current) => ({ sources: [...current.sources, next], selected: next.id }))
    setName("")
  }

  return (
    <div className="ops-layout sources-layout">
      <aside className="ops-list">
        <div className="ops-section-title">
          Sources <span>{sources.length}</span>
        </div>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sources..." />
        {filtered.length === 0 && (
          <div className="ops-note">
            {sources.length === 0
              ? "No sources configured. Add a source to start building your broadcast."
              : "No matching sources."}
          </div>
        )}
        {filtered.map((source) => (
          <button
            type="button"
            key={source.id}
            className={active?.id === source.id ? "active" : ""}
            onClick={() => setWorkspace((current) => ({ ...current, selected: source.id }))}
          >
            {source.name}
            <small>
              {source.type} · {source.status || "Unconfigured"}
            </small>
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
          {type === "widget" && (
            <select
              aria-label="Widget type"
              value={widgetKind}
              onChange={(e) => setWidgetKind(e.target.value)}
            >
              {Object.entries(meta).map(([id, widget]) => (
                <option key={id} value={id}>
                  {widget.name}
                </option>
              ))}
            </select>
          )}
          <button title="Add source">
            <Plus size={15} />
          </button>
        </form>
      </aside>
      <section className="ops-main">
        <div className="ops-section-title">Source preview</div>
        <div className="source-preview">
          <div className="preview-crosshair" />
          <span>
            {active ? `${active.name} (${active.status || "Unconfigured"})` : "No sources configured"}
          </span>
        </div>
      </section>
      <aside className="ops-properties">
        <b>Properties</b>
        {!active ? (
          <div className="ops-note">Select or add a source to edit its properties.</div>
        ) : (
          <>
            <label>
              Name
              <input
                value={active.name}
                onChange={(event) =>
                  setWorkspace((current) => ({
                    ...current,
                    sources: current.sources.map((item) =>
                      item.id === active.id ? { ...item, name: event.target.value } : item,
                    ),
                  }))
                }
              />
            </label>
            <label>
              Type
              <input value={active.type} readOnly />
            </label>
            <label>
              Opacity
              <input
                type="range"
                min={0}
                max={100}
                value={active.opacity}
                onChange={(event) =>
                  setWorkspace((current) => ({
                    ...current,
                    sources: current.sources.map((item) =>
                      item.id === active.id ? { ...item, opacity: Number(event.target.value) } : item,
                    ),
                  }))
                }
              />
            </label>
            <button
              type="button"
              onClick={() =>
                setWorkspace((current) => {
                  const remaining = current.sources.filter((item) => item.id !== active.id)
                  return { sources: remaining, selected: remaining[0]?.id || "" }
                })
              }
            >
              <Trash2 size={14} />
              Delete source
            </button>
          </>
        )}
      </aside>
    </div>
  )
}

export function AlertQueue() {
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
      <section className="ops-panel">
        <div className="ops-section-title">
          Alert queue <span>{paused ? "Paused" : "Running"}</span>
        </div>
        {queue.map((item, index) => (
          <div className="queue-row" key={`${item.name}-${index}`}>
            <b>{item.type}</b>
            <span>
              {item.name} {item.value}
            </span>
            <button onClick={() => setQueue(queue.filter((_, i) => i !== index))}>
              <Trash2 size={14} />
            </button>
          </div>
        ))}
        <div className="ops-actions">
          <button onClick={() => setPaused(!paused)}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button onClick={() => setQueue([])}>Clear queue</button>
          <button onClick={() => setQueue(queue.length ? [...queue.slice(1), queue[0]] : [])}>
            <SkipForward size={14} />
            Skip
          </button>
        </div>
      </section>
      <aside className="ops-panel">
        <div className="ops-section-title">Alert defaults</div>
        <label>
          Cooldown (seconds)
          <input
            type="number"
            min={0}
            value={cooldown}
            onChange={(event) => setCooldown(Number(event.target.value))}
          />
        </label>
        <label>
          Visual preset
          <select
            value={preset}
            onChange={(event) => setConfig((current) => ({ ...current, preset: event.target.value }))}
          >
            <option>Classic Donation</option>
            <option>Broadcast Lower Third</option>
            <option>Editorial</option>
          </select>
        </label>
        <label>
          Entrance
          <select
            value={entrance}
            onChange={(event) => setConfig((current) => ({ ...current, entrance: event.target.value }))}
          >
            <option>Fade</option>
            <option>Slide</option>
            <option>Pop</option>
          </select>
        </label>
        <div className="ops-note">
          Preview and replay actions are local simulation; live production alerts require platform events.
        </div>
      </aside>
    </div>
  )
}

function MixerPage() {
  return (
    <section className="mixer-page">
      <AudioMixer />
    </section>
  )
}

function ChatPage() {
  const live = useLive(true)
  const [messages, setMessages] = usePersistedState(
    "stream-chat",
    [] as { time: string; name: string; text: string }[],
  )
  const [text, setText] = useState("")
  return (
    <div className="chat-page">
      <div className="ops-section-title">Messages</div>
      <div className="chat-stream">
        <ActivityFeed {...live} chat />
        <h4>Local operator notes</h4>
        {messages.length === 0 ? (
          <div className="ops-note">No local notes.</div>
        ) : (
          messages.map((message, index) => (
            <div key={index}>
              <time>{message.time}</time>
              <b>{message.name}</b>
              <span>{message.text}</span>
            </div>
          ))
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!text.trim()) return
          setMessages((items) => [
            ...items,
            { time: new Date().toLocaleTimeString(), name: "operator", text: text.trim() },
          ])
          setText("")
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Send a local operator message"
        />
        <button>Save note</button>
      </form>
    </div>
  )
}

function EventsPage() {
  const [filter, setFilter] = useState("All")
  const [search, setSearch] = useState("")
  const [history, store] = useState<AppEvent[]>([])
  const [error, setError] = useState("")
  const live = useLive(true)
  const [platform, choose] = useState("All")
  useEffect(() => {
    fetchEvents(100)
      .then(store)
      .catch(() => setError("Event history unavailable"))
  }, [])
  const events = useMemo(
    () =>
      Array.from(
        new Map([...history, ...live.events].map((e) => [e.source + ":" + e.id, e])).values(),
      ).sort((a, b) => b.timestamp - a.timestamp),
    [history, live.events],
  )
  const filtered = events.filter(
    (e) =>
      (filter === "All" || filter === e.type) &&
      (platform === "All" || e.source === platform) &&
      [e.source, e.type, e.user?.nickname, e.user?.username, eventLabel(e)]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  return (
    <div className="events-page">
      <div className="ops-section-title">
        Event Activity <span>{live.connected ? "Receiving live events" : "Reconnecting…"}</span>
      </div>
      <div className="event-tools">
        <label>
          <Search size={14} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events" />
        </label>
        <select aria-label="Event type" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {["All", ...new Set(events.map((e) => e.type))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select aria-label="Platform" value={platform} onChange={(e) => choose(e.target.value)}>
          {["All", ...new Set(events.map((e) => e.source))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="event-table">
        <div>
          <b>Time</b>
          <b>Type</b>
          <b>Actor</b>
          <b>Detail</b>
        </div>
        {!filtered.length && <p>No matching events</p>}
        {filtered.map((e) => (
          <div key={e.source + ":" + e.id}>
            <span>{new Date(e.timestamp).toLocaleTimeString()}</span>
            <span>{e.type}</span>
            <span>{e.user?.nickname || e.user?.username || "—"}</span>
            <span>
              {e.source} · {eventLabel(e)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function MediaPage() {
  const [items, setItems] = usePersistedState(
    "media-library",
    [] as { title: string; type: string; status: string; sender: string }[],
  )
  return (
    <div className="media-page">
      <MediaAssets />
      <div className="ops-section-title">
        Media queue <span>{items.length} items · manual approval</span>
      </div>
      {items.length === 0 ? (
        <div className="ops-note">
          No media queued. Upload or approve a media request to start playback.
        </div>
      ) : (
        <div className="media-table">
          <div>
            <b>Media</b>
            <b>Type</b>
            <b>Sender</b>
            <b>Status</b>
            <b>Actions</b>
          </div>
          {items.map((item, index) => (
            <div key={`${item.title}-${index}`}>
              <span>{item.title}</span>
              <span>{item.type}</span>
              <span>{item.sender}</span>
              <span>{item.status}</span>
              <span>
                <button
                  onClick={() =>
                    setItems((list) => list.map((i, n) => (n === index ? { ...i, status: "Playing" } : i)))
                  }
                >
                  Play
                </button>
                <button onClick={() => setItems((list) => list.filter((_, n) => n !== index))}>
                  Remove
                </button>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function AnalyticsPage() {
  const [events, setEvents] = useState<any[]>([])
  const [error, setError] = useState("")
  useEffect(() => {
    fetch("/api/events?limit=500")
      .then(async (response) => {
        if (!response.ok) throw new Error()
        setEvents(
          (await response.json()).events.filter((e: { source: string }) => e.source !== "simulator"),
        )
      })
      .catch(() => setError("Event history unavailable"))
  }, [])
  const chatCount = events.filter((event) => event.type === "chat").length
  const giftCount = events
    .filter((event) => event.type === "gift")
    .reduce((sum, event) => sum + (event.count || 0), 0)
  const donationTotal = events
    .filter((event) => event.type === "donation" && event.currency === "IDR")
    .reduce((sum, event) => sum + (event.amount || 0), 0)
  const hourly = Array.from(
    { length: 24 },
    (_, index) => events.filter((event) => new Date(event.timestamp).getHours() === index).length,
  )
  const max = Math.max(1, ...hourly)
  return (
    <div className="analytics-page">
      <div className="ops-section-title">
        Stream analytics <span>Latest 500 events · simulator excluded</span>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="analytics-grid">
        <div>
          <small>Peak/concurrent viewers</small>
          <b>Unavailable</b>
        </div>
        <div>
          <small>Chat messages</small>
          <b>{chatCount}</b>
        </div>
        <div>
          <small>Gifts</small>
          <b>{giftCount}</b>
        </div>
        <div>
          <small>Donations · IDR</small>
          <b>Rp{donationTotal.toLocaleString("id-ID")}</b>
        </div>
      </div>
      <section className="analytics-chart">
        <b>Events by local hour · 00–23</b>
        <div>
          {hourly.map((value, index) => (
            <i
              key={index}
              style={{ height: `${Math.round((value / max) * 100)}%` }}
              title={`${index}:00 · ${value} events`}
            />
          ))}
        </div>
      </section>
    </div>
  )
}

function SettingsPage() {
  const [settings, setSettings] = useState({
    workspace: "Main",
    resolution: "1920 × 1080",
    fps: "60",
    theme: "dark",
  })
  const [status, setStatus] = useState("")
  const [ready, readyState] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    readSettings(undefined, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return
        setSettings(
          (current) =>
            Object.fromEntries(
              Object.entries(current).map(([k, v]) => [k, typeof data[k] === "string" ? data[k] : v]),
            ) as typeof current,
        )
        readyState(true)
        setStatus("Connected")
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("Settings unavailable. Check connection or API key.")
      })
    return () => controller.abort()
  }, [attempt])
  async function save() {
    try {
      await updateSettings(() => settings)
      setStatus("Saved")
    } catch {
      setStatus("Save failed")
    }
  }
  return (
    <div className="settings-page">
      <div className="ops-section-title">
        Application settings{" "}
        <button type="button" disabled={!ready} onClick={save}>
          Save
        </button>
      </div>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          const form = e.currentTarget
          setDashboardKey(String(new FormData(form).get("key") || ""))
          form.reset()
          readyState(false)
          setStatus("Checking…")
          retry((n) => n + 1)
        }}
      >
        <input type="password" autoComplete="off" name="key" placeholder="API key · until reload" />
        <button>Connect</button>
      </form>
      <fieldset disabled={!ready} className="settings-grid">
        <label>
          Workspace
          <input
            value={settings.workspace}
            onChange={(event) => setSettings({ ...settings, workspace: event.target.value })}
          />
        </label>
        <label>
          Canvas resolution
          <select
            value={settings.resolution}
            onChange={(event) => setSettings({ ...settings, resolution: event.target.value })}
          >
            <option>1920 × 1080</option>
            <option>1280 × 720</option>
          </select>
        </label>
        <label>
          Frame rate
          <select
            value={settings.fps}
            onChange={(event) => setSettings({ ...settings, fps: event.target.value })}
          >
            <option>30</option>
            <option>60</option>
          </select>
        </label>
        <label>
          Theme
          <select
            value={settings.theme}
            onChange={(event) => setSettings({ ...settings, theme: event.target.value })}
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
        </label>
      </fieldset>
      <div className="ops-note" role="status">
        {status || "Settings are stored on the server."}
      </div>
    </div>
  )
}
