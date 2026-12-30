import { SavedSources } from "../OperationalPages"
import { Fragment, useEffect, useRef, useState, type PointerEvent as Pointer, type ReactNode } from "react"
import {
  MousePointer2,
  Hand,
  Type,
  Square,
  ImagePlus,
  Blocks,
  Undo2,
  Redo2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Play,
  Pause,
  SkipBack,
  Diamond,
  Copy,
  Trash2,
  PanelLeft,
  PanelRight,
  Maximize,
  AlignCenterHorizontal,
  Group,
  ZoomIn,
  ZoomOut,
  Plus,
  Repeat,
  Scan,
  Layers,
  GripVertical,
} from "lucide-react"
import { SourcePicker } from "../SourcePicker"
import { widgets, type Entry } from "../sourceLibrary"
import { frame, makeLayer, newScene, pose, type Layer, type Scene, type Workspace } from "./model"
import { workspace, saveWorkspace, publish } from "./workspace"
import { Inspector } from "./Inspector"
import { LayerContent, layerStyle } from "./Graphic"

type Props = { sources?: boolean; motion: boolean; focusId?: string; library: () => void }
export function Editor(props: Props) {
  const [data, load] = useState<Workspace>(),
    [error, fail] = useState("")
  useEffect(() => {
    let active = true
    workspace()
      .then((w) => {
        if (active) load(w)
      })
      .catch(() => fail("Could not load scenes. Check Studio access."))
    return () => {
      active = false
    }
  }, [])
  return data ? (
    <Tools {...props} initial={data} />
  ) : (
    <div className="signal">{error || "Loading scenes…"}</div>
  )
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
function Tools({ motion, focusId, library, initial, sources }: Props & { initial: Workspace }) {
  const [saved, showSaved] = useState(false)
  const [doc, setDoc] = useState(initial),
    [ids, select] = useState<string[]>(focusId ? [focusId] : []),
    [status, setStatus] = useState("Saved")
  const scene = doc.scenes.find((s) => s.id === doc.selectedScene) ?? doc.scenes[0],
    layers = scene.sources,
    w = scene.width ?? 1920,
    h = scene.height ?? 1080
  const selected = layers.filter((l) => ids.includes(l.id)),
    first = selected[0]
  const undo = useRef<Workspace[]>([]),
    redo = useRef<Workspace[]>([]),
    clipboard = useRef<Layer[]>([])
  const [tab, setTab] = useState("Layers"),
    [tool, setTool] = useState("Select"),
    [picker, open] = useState(false),
    [preview, view] = useState(false),
    [full, expand] = useState(false)
  const [safe, guide] = useState(true),
    [snap, magnet] = useState(true),
    [zoom, magnify] = useState(1),
    [pan, move] = useState([0, 0]),
    [fit, measure] = useState(0.3),
    [marquee, box] = useState<number[]>(),
    [guideXY, show] = useState([false, false])
  const [folded, fold] = useState<string[]>([])
  const [menu, context] = useState<number[]>(),
    [url, setUrl] = useState(""),
    [key, auth] = useState("")
  const [size, resize] = useState<number[]>(
    () =>
      JSON.parse(localStorage.getItem("sg-layout-" + motion) ?? "null") ?? [202, 260, motion ? 258 : 150],
  )
  const stage = useRef<HTMLDivElement>(null),
    board = useRef<HTMLDivElement>(null),
    root = useRef<HTMLElement>(null)
  const [time, seek] = useState(0),
    [playing, play] = useState(false),
    [repeat, loop] = useState(true),
    [ticks, stretch] = useState(1)
  const length = scene.length ?? 6000,
    start = scene.loopStart ?? 0,
    end = scene.loopEnd ?? length
  const last = useRef(initial),
    pending = useRef<Workspace | undefined>(undefined),
    serial = useRef(0)
  function flush() {
    const value = pending.current
    if (!value) return
    pending.current = undefined
    const n = ++serial.current
    void saveWorkspace(value)
      .then(() => {
        if (n === serial.current && !pending.current) setStatus("Saved")
      })
      .catch(() => {
        if (n === serial.current && !pending.current) {
          pending.current = value
          setStatus("Retry save")
        }
      })
  }
  useEffect(() => {
    if (doc === last.current) return
    last.current = doc
    pending.current = doc
    setStatus("Saving…")
    const t = setTimeout(flush, 260)
    return () => clearTimeout(t)
  }, [doc])
  useEffect(() => {
    window.addEventListener("pagehide", flush)
    return () => {
      window.removeEventListener("pagehide", flush)
      flush()
    }
  }, [])
  useEffect(() => {
    localStorage.setItem("sg-layout-" + motion, JSON.stringify(size))
  }, [size, motion])
  useEffect(() => {
    const obs = new ResizeObserver(([{ contentRect: r }]) =>
      measure(Math.max(0.01, Math.min((r.width - 64) / w, (r.height - 64) / h))),
    )
    obs.observe(stage.current!)
    return () => obs.disconnect()
  }, [w, h])
  useEffect(() => {
    if (!playing) return
    let id = 0
    const origin = performance.now() - (time >= end || time < start ? start : time)
    function tick(now: number) {
      const t = now - origin
      if (t >= end && !repeat) {
        seek(end)
        play(false)
        return
      }
      seek(start + ((t - start) % (end - start)))
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, end, start, repeat])
  const ratio = fit * zoom
  function remember() {
    undo.current = [...undo.current.slice(-59), doc]
    redo.current = []
  }
  function commit(next: Workspace, record = true) {
    if (record) remember()
    setDoc(next)
  }
  function change(p: Partial<Scene>, record = true) {
    commit({ ...doc, scenes: doc.scenes.map((s) => (s.id === scene.id ? { ...scene, ...p } : s)) }, record)
  }
  function edit(fn: (l: Layer) => Layer, record = true) {
    change({ sources: layers.map((l) => (ids.includes(l.id) && !l.locked ? fn(l) : l)) }, record)
  }
  function patch(p: Partial<Layer>) {
    edit((l) => {
      const next = { ...l, ...p }
      if (l.frames?.length && Object.keys(p).some((k) => k in frame(l, time))) {
        const t = Math.round(time),
          f = frame({ ...l, ...pose({ ...l, effect: "Cut", delay: 0 }, t), ...p }, t)
        next.frames = [...l.frames.filter((v) => v.t !== t), f].sort((a, b) => a.t - b.t)
      }
      return next
    })
  }
  function history(back: boolean) {
    const [from, to] = back ? [undo, redo] : [redo, undo]
    const value = from.current.pop()
    if (value) {
      to.current.push(doc)
      setDoc(value)
    }
  }
  function add(e: Entry, x = 50, y = 50) {
    const l = e.original ? { ...e.original, id: crypto.randomUUID() } : makeLayer(e, x, y)
    change({ sources: [...layers, l] })
    select([l.id])
    setTool("Select")
    open(false)
    setTab("Layers")
  }
  function duplicate(rows = selected) {
    const copies = rows.map((l) => ({
      ...l,
      id: crypto.randomUUID(),
      name: l.name + " copy",
      x: l.x + 2,
      y: l.y + 2,
      locked: false,
      instanceId: undefined,
      groups: [],
    }))
    if (!copies.length) return
    change({ sources: [...layers, ...copies] })
    select(copies.map((l) => l.id))
  }
  function remove() {
    change({ sources: layers.filter((l) => !ids.includes(l.id) || l.locked) })
    select([])
  }
  function group() {
    if (selected.length < 2) return
    const id = prompt("Group name", "Group " + (layers.length + 1))
    if (id) edit((l) => ({ ...l, groups: [id, ...(l.groups ?? [])] }))
  }
  function choose(l: Layer, shift = false, single = false) {
    const group = l.groups?.[0],
      next = group && !single ? layers.filter((s) => s.groups?.[0] === group).map((s) => s.id) : [l.id]
    const picked = shift
      ? ids.includes(l.id)
        ? ids.filter((x) => !next.includes(x))
        : [...new Set([...ids, ...next])]
      : next
    select(picked)
    return picked
  }
  function align(k: string) {
    const sorted = [...selected].sort((a, b) => a.x - b.x)
    const gap = (100 - sorted.reduce((n, l) => n + l.width, 0)) / Math.max(1, sorted.length - 1)
    edit((l) => ({
      ...l,
      ...(k === "Top"
        ? { y: 0 }
        : k === "Middle"
          ? { y: (100 - l.height) / 2 }
          : k === "Bottom"
            ? { y: 100 - l.height }
            : {
                x:
                  k === "Left"
                    ? 0
                    : k === "Right"
                      ? 100 - l.width
                      : k === "Space"
                        ? sorted.slice(0, sorted.indexOf(l)).reduce((n, s) => n + s.width + gap, 0)
                        : (100 - l.width) / 2,
              }),
    }))
  }
  function mark() {
    const t = Math.round(time)
    edit((l) => {
      const old = l.frames ?? [],
        existing = old.some((f) => f.t === t)
      return {
        ...l,
        frames: existing
          ? old.filter((f) => f.t !== t)
          : [...old, frame({ ...l, ...pose({ ...l, effect: "Cut", delay: 0 }, t) }, t)].sort(
              (a, b) => a.t - b.t,
            ),
      }
    })
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        open(false)
        showSaved(false)
        context(undefined)
        view(false)
        expand(false)
        setTool("Select")
        return
      }
      if (saved || picker || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return
      const k = e.key.toLowerCase(),
        cmd = e.metaKey || e.ctrlKey
      if (cmd && ["z", "y", "c", "v", "d", "a", "g", "s"].includes(k)) {
        e.preventDefault()
        if (k === "z" || k === "y") history(k === "z" && !e.shiftKey)
        if (k === "a") select(layers.map((l) => l.id))
        if (k === "c") clipboard.current = selected
        if (k === "v") duplicate(clipboard.current)
        if (k === "d") duplicate()
        if (k === "g") group()
        if (k === "s") flush()
      } else if (k === "delete" || k === "backspace") remove()
      else if (k === " " && (e.target as HTMLElement).tagName !== "BUTTON") {
        e.preventDefault()
        play(!playing)
      } else if (k.startsWith("arrow")) {
        e.preventDefault()
        const d = e.shiftKey ? 10 : 1
        edit((l) => ({
          ...l,
          x: l.x + ((d * 100) / w) * (k === "arrowleft" ? -1 : k === "arrowright" ? 1 : 0),
          y: l.y + ((d * 100) / h) * (k === "arrowup" ? -1 : k === "arrowdown" ? 1 : 0),
        }))
      } else if (!cmd && ["v", "h", "t", "r"].includes(k))
        setTool(({ v: "Select", h: "Hand", t: "Text", r: "Shape" } as Record<string, string>)[k])
    }
    window.addEventListener("keydown", keydown)
    return () => window.removeEventListener("keydown", keydown)
  })
  function drag(e: Pointer, fn: (x: number, y: number, a: PointerEvent) => void, done = () => {}) {
    e.preventDefault()
    e.stopPropagation()
    const update = (a: PointerEvent) => fn(a.clientX - e.clientX, a.clientY - e.clientY, a)
    const stop = () => {
      window.removeEventListener("pointermove", update)
      window.removeEventListener("pointerup", stop)
      window.removeEventListener("pointercancel", stop)
      done()
    }
    window.addEventListener("pointermove", update)
    window.addEventListener("pointerup", stop)
    window.addEventListener("pointercancel", stop)
  }
  function begin(e: Pointer, l?: Layer, handle = "") {
    if (e.button !== 0 || preview) return
    if (tool === "Hand") {
      drag(e, (x, y) => move([pan[0] + x, pan[1] + y]))
      return
    }
    const r = board.current!.getBoundingClientRect(),
      sx = ((e.clientX - r.left) * 100) / r.width,
      sy = ((e.clientY - r.top) * 100) / r.height
    if (tool !== "Select") {
      add(
        { id: tool, name: tool, kind: tool === "Text" ? "text" : "shape", category: "", description: "" },
        sx,
        sy,
      )
      return
    }
    if (!l) {
      select([])
      drag(
        e,
        (x, y) => {
          const dx = (x / r.width) * 100,
            dy = (y / r.height) * 100,
            a = Math.min(sx, sx + dx),
            b = Math.min(sy, sy + dy)
          box([a, b, Math.abs(dx), Math.abs(dy)])
          select(
            layers
              .filter(
                (s) =>
                  s.visible &&
                  s.x < a + Math.abs(dx) &&
                  s.y < b + Math.abs(dy) &&
                  s.x + s.width > a &&
                  s.y + s.height > b,
              )
              .map((s) => s.id),
          )
        },
        () => box(undefined),
      )
      return
    }
    const chosen = ids.includes(l.id) && !e.shiftKey ? ids : choose(l, e.shiftKey, e.altKey)
    if (l.locked) return
    const angle = (x: number, y: number) =>
      Math.atan2(
        y - r.top - ((l.y + l.height / 2) * r.height) / 100,
        x - r.left - ((l.x + l.width / 2) * r.width) / 100,
      )
    let started = false
    drag(
      e,
      (x, y, a) => {
        if (!started) {
          remember()
          started = true
        }
        let dx = (x / r.width) * 100,
          dy = (y / r.height) * 100
        const grid = (v: number, dim: number) => (Math.round((v * dim) / 800) * 800) / dim
        if (!handle && snap && !a.altKey) {
          dx = grid(l.x + dx, w) - l.x
          dy = grid(l.y + dy, h) - l.y
          const cx = Math.abs(l.x + dx + l.width / 2 - 50) < 1,
            cy = Math.abs(l.y + dy + l.height / 2 - 50) < 1
          if (cx) dx = 50 - l.width / 2 - l.x
          if (cy) dy = 50 - l.height / 2 - l.y
          show([cx, cy])
        }
        change(
          {
            sources: layers.map((original) => {
              if (!chosen.includes(original.id) || original.locked) return original
              const s = original.frames?.length
                ? { ...original, ...pose({ ...original, delay: 0, effect: "Cut" }, time) }
                : original
              function commitPosition(next: Layer) {
                if (!original.frames?.length) return next
                const t = Math.round(time)
                return {
                  ...original,
                  width: next.width,
                  height: next.height,
                  frames: [...original.frames.filter((f) => f.t !== t), frame(next, t)].sort(
                    (a, b) => a.t - b.t,
                  ),
                }
              }
              if (handle === "spin")
                return commitPosition({
                  ...s,
                  rotation: Math.round(
                    (s.rotation ?? 0) +
                      ((angle(a.clientX, a.clientY) - angle(e.clientX, e.clientY)) * 180) / Math.PI,
                  ),
                })
              if (!handle) return commitPosition({ ...s, x: s.x + dx, y: s.y + dy })
              const width = Math.max(0.5, s.width + (handle.includes("w") ? -dx : dx)),
                height =
                  s.ratio || a.shiftKey
                    ? (s.height * width) / s.width
                    : Math.max(0.5, s.height + (handle.includes("n") ? -dy : dy))
              return commitPosition({
                ...s,
                width,
                height,
                x: s.x + (handle.includes("w") ? s.width - width : 0),
                y: s.y + (handle.includes("n") ? s.height - height : 0),
              })
            }),
          },
          false,
        )
      },
      () => show([false, false]),
    )
  }
  function split(i: number, e: Pointer) {
    drag(e, (x, y) =>
      resize(
        size.map((s, n) =>
          i === n ? clamp(s + (i === 2 ? -y : i === 1 ? -x : x), 110, i === 2 ? 480 : 420) : s,
        ),
      ),
    )
  }
  function toggle(i: number) {
    resize(size.map((s, n) => (n === i ? (s ? 0 : [202, 260, 185][i]) : s)))
  }
  function icon(title: string, node: ReactNode, fn: () => void, active = false, disabled = false) {
    return (
      <button
        type="button"
        key={title}
        title={title}
        aria-label={title}
        aria-pressed={active}
        disabled={disabled}
        onClick={fn}
      >
        {node}
      </button>
    )
  }
  function actions() {
    return (
      <>
        {icon("Duplicate Ctrl+D", <Copy />, () => duplicate())}
        {icon("Group Ctrl+G", <Group />, group, false, ids.length < 2)}
        {icon("Delete", <Trash2 />, remove)}
      </>
    )
  }
  const left = full || preview ? 0 : size[0],
    right = full || preview ? 0 : size[1],
    bottom = full ? 0 : size[2]
  function activate(s: Scene) {
    commit({ ...doc, selectedScene: s.id })
    select([])
    seek(0)
    play(false)
  }
  function create() {
    const name = prompt("Scene name", "Scene " + (doc.scenes.length + 1))
    if (name) {
      const s = newScene(name)
      commit({ scenes: [...doc.scenes, s], selectedScene: s.id })
      select([])
    }
  }
  function resolution(value: string) {
    const [width, height] = (value === "Custom" ? (prompt("Width x height", "1920x1080") ?? "") : value)
      .split(/[x×]/)
      .map(Number)
    if (width >= 64 && width <= 8192 && height >= 64 && height <= 8192) change({ width, height })
  }
  const presets = ["1920x1080", "1080x1920", "2560x1440", "1280x720", "1080x1080"]
  const ruler = (e: Pointer) => {
    const r = e.currentTarget.getBoundingClientRect()
    const at = (x: number) => seek(Math.round(clamp((x - r.left) / r.width, 0, 1) * length))
    at(e.clientX)
    play(false)
    drag(e, (_x, _y, a) => at(a.clientX))
  }
  return (
    <section
      ref={root}
      className={"signal sg-editor" + (full ? " sg-full" : "")}
      style={{
        gridTemplateColumns: left + "px minmax(0,1fr) " + right + "px",
        gridTemplateRows: "48px minmax(0,1fr) " + bottom + "px 30px",
      }}
      onPointerDown={() => context(undefined)}
    >
      <header className="sg-bar">
        <b className="sg-brand">{sources ? "Sources" : motion ? "Animation Studio" : "Overlay Editor"}</b>
        <select
          aria-label="Active scene"
          value={scene.id}
          onChange={(e) => activate(doc.scenes.find((s) => s.id === e.target.value)!)}
        >
          {doc.scenes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        {status === "Retry save" ? (
          <button onClick={flush}>Retry save</button>
        ) : (
          <small role="status">{status}</small>
        )}
        {icon("Undo Ctrl+Z", <Undo2 />, () => history(true), false, !undo.current.length)}
        {icon("Redo Ctrl+Shift+Z", <Redo2 />, () => history(false), false, !redo.current.length)}
        <i />
        {icon("Select V", <MousePointer2 />, () => setTool("Select"), tool === "Select")}
        {icon("Hand H", <Hand />, () => setTool("Hand"), tool === "Hand")}
        {icon("Text T", <Type />, () => setTool("Text"), tool === "Text")}
        {icon("Shape R", <Square />, () => setTool("Shape"), tool === "Shape")}
        {icon("Media & sources", <ImagePlus />, () => open(true))}
        {icon("Widget Library", <Blocks />, () => {
          flush()
          library()
        })}
        {icon("Center horizontally", <AlignCenterHorizontal />, () => align("Center"), false, !first)}
        <select aria-label="Resolution" value={w + "x" + h} onChange={(e) => resolution(e.target.value)}>
          {[...new Set([...presets, w + "x" + h, "Custom"])].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          aria-pressed={preview}
          onClick={() => {
            view(!preview)
            seek(0)
            play(!preview)
          }}
        >
          {preview ? "Edit" : "Preview"}
        </button>
        <button className="primary" onClick={() => setUrl("publish")}>
          Publish
        </button>
      </header>
      {left > 0 && (
        <aside className="sg-layers">
          {sources && (
            <div className="sg-wrap">
              <button className="primary" onClick={() => open(true)}>
                Add source
              </button>
              <button onClick={() => showSaved(true)}>Saved sources</button>
            </div>
          )}
          <div className="sg-tabs">
            {["Layers", "Assets", "Widgets", "Scenes"].map((t) => (
              <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                {t}
              </button>
            ))}
          </div>
          <div className="sg-line">
            <small>
              {tab.toUpperCase()} / {tab === "Scenes" ? doc.scenes.length : layers.length}
            </small>
            {icon(tab === "Scenes" ? "New scene" : "Add source", <Plus />, () =>
              tab === "Scenes" ? create() : open(true),
            )}
          </div>
          {tab === "Layers" && (
            <>
              {!layers.length && <button onClick={() => open(true)}>+ Add first layer</button>}
              {[...layers].reverse().map((l, n, rows) => {
                const paths = (l.groups ?? []).map((_, i) => l.groups!.slice(0, i + 1).join(" / "))
                const hidden = paths.some((k) => folded.includes(k))
                return (
                  <Fragment key={l.id}>
                    {paths.map((path, i) =>
                      rows[n - 1]?.groups?.slice(0, i + 1).join(" / ") === path ||
                      paths.slice(0, i).some((k) => folded.includes(k)) ? null : (
                        <button
                          className="sg-asset"
                          key={path}
                          style={{ paddingLeft: 8 + i * 8 }}
                          onClick={() =>
                            fold(
                              folded.includes(path) ? folded.filter((k) => k !== path) : [...folded, path],
                            )
                          }
                        >
                          {folded.includes(path) ? "▸" : "▾"} {l.groups![i]}
                        </button>
                      ),
                    )}
                    {!hidden && (
                      <div
                        style={{ paddingLeft: paths.length * 6 }}
                        className={"sg-row " + (ids.includes(l.id) ? "picked" : "")}
                        draggable
                        onDragStart={(e) => e.dataTransfer.setData("layer", l.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          const from = e.dataTransfer.getData("layer"),
                            row = layers.find((s) => s.id === from)
                          if (!row || row === l) return
                          const next = layers.filter((s) => s !== row)
                          next.splice(layers.indexOf(l), 0, row)
                          change({ sources: next })
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          if (!ids.includes(l.id)) choose(l)
                          context([e.clientX, e.clientY])
                        }}
                      >
                        <GripVertical />
                        <button
                          onClick={(e) => choose(l, e.shiftKey, e.altKey)}
                          onDoubleClick={() => {
                            const name = prompt("Layer name", l.name)
                            if (name) change({ sources: layers.map((s) => (s === l ? { ...s, name } : s)) })
                          }}
                        >
                          {l.type === "text" ? <Type /> : l.type === "widget" ? <Blocks /> : <Layers />}
                          <span>{l.name}</span>
                        </button>
                        {icon(l.locked ? "Unlock" : "Lock", l.locked ? <Lock /> : <Unlock />, () =>
                          change({
                            sources: layers.map((s) => (s === l ? { ...s, locked: !s.locked } : s)),
                          }),
                        )}
                        {icon(l.visible ? "Hide" : "Show", l.visible ? <Eye /> : <EyeOff />, () =>
                          change({
                            sources: layers.map((s) => (s === l ? { ...s, visible: !s.visible } : s)),
                          }),
                        )}
                      </div>
                    )}
                  </Fragment>
                )
              })}
              {first && (
                <>
                  <div className="sg-wrap">
                    {actions()}
                    {first.groups?.length ? (
                      <button onClick={() => edit((l) => ({ ...l, groups: l.groups?.slice(1) }))}>
                        Ungroup
                      </button>
                    ) : null}
                  </div>
                  <button
                    onClick={() => {
                      const name = prompt("Move to group", first.groups?.[0] ?? "")
                      if (name !== null) patch({ groups: name ? [name] : [] })
                    }}
                  >
                    Move to group…
                  </button>
                </>
              )}
            </>
          )}
          {tab === "Scenes" &&
            doc.scenes.map((s) => (
              <button
                className="sg-asset"
                key={s.id}
                aria-pressed={scene === s}
                onClick={() => activate(s)}
              >
                {s.name}　{s.sources.length}
              </button>
            ))}
          {tab === "Assets" && (
            <>
              <button onClick={() => open(true)}>Browse media & sources</button>
              {doc.scenes
                .flatMap((s) => s.sources)
                .map((l) => (
                  <button className="sg-asset" key={l.id} onClick={() => duplicate([l])}>
                    {l.name}
                  </button>
                ))}
            </>
          )}
          {tab === "Widgets" &&
            widgets.map((e) => (
              <button
                key={e.id}
                draggable
                onDragStart={(a) => a.dataTransfer.setData("widget", e.id)}
                className="sg-asset"
                onClick={() => add(e)}
              >
                {e.name}
              </button>
            ))}
          <div className="sg-split" onPointerDown={(e) => split(0, e)} />
        </aside>
      )}
      <div
        ref={stage}
        className="sg-stage"
        style={{ cursor: tool === "Hand" ? "grab" : tool === "Select" ? "default" : "crosshair" }}
        onPointerDown={(e) => begin(e)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const item = widgets.find((k) => k.id === e.dataTransfer.getData("widget")),
            r = board.current!.getBoundingClientRect()
          if (item)
            add(item, ((e.clientX - r.left) * 100) / r.width, ((e.clientY - r.top) * 100) / r.height)
        }}
      >
        <div
          className="sg-board sg-check"
          ref={board}
          style={{
            width: w,
            height: h,
            transform: "translate(-50%,-50%) scale(" + ratio + ")",
            left: "calc(50% + " + pan[0] + "px)",
            top: "calc(50% + " + pan[1] + "px)",
          }}
        >
          {layers.map((l, i) => {
            const active = ids.includes(l.id) && !preview
            if (!l.visible && !l.frames?.length) return null
            return (
              <div
                key={l.id}
                className="sg-object"
                data-layer={l.name}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  begin(e, l)
                }}
                style={{
                  ...layerStyle(l, time, i),
                  outline: active ? 1 / ratio + "px solid #d6fa52" : "",
                  pointerEvents: preview ? "none" : undefined,
                }}
              >
                <div style={{ width: "100%", height: "100%", pointerEvents: "none" }}>
                  <LayerContent layer={l} time={time} index={i} test animate={playing} />
                </div>
                {active &&
                  !l.locked &&
                  ["nw", "ne", "se", "sw", "spin"].map((k) => (
                    <i
                      key={k}
                      aria-label={k === "spin" ? "Rotate" : "Resize " + k}
                      className={"sg-handle " + k}
                      style={{
                        width: 8 / ratio,
                        height: 8 / ratio,
                        top: k === "spin" ? -23 / ratio : undefined,
                      }}
                      onPointerDown={(e) => begin(e, l, k)}
                    />
                  ))}
              </div>
            )
          })}
          {safe && !preview && <div className="sg-safe" />}
          {guideXY[0] && <i className="sg-vguide" />}
          {guideXY[1] && <i className="sg-hguide" />}
          {marquee && (
            <div
              style={{
                position: "absolute",
                border: "2px solid #d6fa52",
                background: "#d6fa5222",
                left: marquee[0] + "%",
                top: marquee[1] + "%",
                width: marquee[2] + "%",
                height: marquee[3] + "%",
              }}
            />
          )}
        </div>
        <small className="sg-stamp">
          TEST PREVIEW　/　{w} × {h}
        </small>
      </div>
      {right > 0 && (
        <aside className="sg-inspect">
          <div className="sg-split right" onPointerDown={(e) => split(1, e)} />
          <div className="sg-line">
            <b>
              {first ? (selected.length > 1 ? selected.length + " layers" : "Properties") : "Composition"}
            </b>
            {first && icon("Deselect", <Square />, () => select([]))}
          </div>
          {first ? (
            <>
              <div className="sg-wrap">
                {["Left", "Center", "Right", "Top", "Middle", "Bottom", "Space"].map((k) => (
                  <button key={k} disabled={k === "Space" && ids.length < 2} onClick={() => align(k)}>
                    {k}
                  </button>
                ))}
              </div>
              <Inspector
                l={
                  first.frames?.length
                    ? { ...first, ...pose({ ...first, effect: "Cut", delay: 0 }, time) }
                    : first
                }
                w={w}
                h={h}
                change={patch}
              />
            </>
          ) : (
            <>
              <label>
                Name
                <input value={scene.name} onChange={(e) => change({ name: e.target.value })} />
              </label>
              <label>
                Duration ms
                <input
                  type="number"
                  min={1000}
                  max={120000}
                  value={length}
                  onChange={(e) =>
                    change({
                      length: clamp(Number(e.target.value), 1000, 120000),
                      loopStart: 0,
                      loopEnd: undefined,
                    })
                  }
                />
              </label>
              <button onClick={() => open(true)}>Add source</button>
              <button onClick={library}>Widget Library</button>
            </>
          )}
        </aside>
      )}
      {bottom > 0 && (
        <section className="sg-timeline">
          <div className="sg-split bottom" onPointerDown={(e) => split(2, e)} />
          <div className="sg-line">
            {icon("Go to start", <SkipBack />, () => {
              play(false)
              seek(start)
            })}
            {icon("Play / pause Space", playing ? <Pause /> : <Play />, () => play(!playing))}
            {icon("Loop", <Repeat />, () => loop(!repeat), repeat)}
            <output>{(time / 1000).toFixed(3)} s</output>
            <button disabled={!first} onClick={mark}>
              <Diamond />
              {first?.frames?.some((f) => f.t === Math.round(time)) ? "Remove key" : "Add key"}
            </button>
            <button
              disabled={Math.round(time) >= end}
              onClick={() => change({ loopStart: Math.round(time) })}
            >
              In {start}
            </button>
            <button
              disabled={Math.round(time) <= start}
              onClick={() => change({ loopEnd: Math.round(time) })}
            >
              Out {end}
            </button>
            {icon("Zoom timeline out", <ZoomOut />, () => stretch(Math.max(1, ticks - 1)))}
            {icon("Zoom timeline in", <ZoomIn />, () => stretch(Math.min(10, ticks + 1)))}
          </div>
          <div className="sg-tracks">
            <div style={{ width: ticks * 100 + "%" }}>
              <div className="sg-track">
                <b>TIME / SEC</b>
                <div onPointerDown={ruler}>
                  {Array.from({ length: ticks * 8 }, (_, i) => (
                    <small key={i}>{((i * length) / (8000 * ticks)).toFixed(2)}</small>
                  ))}
                </div>
              </div>
              {layers.map((l) => (
                <div className="sg-track" key={l.id}>
                  <button aria-pressed={ids.includes(l.id)} onClick={() => select([l.id])}>
                    {l.name}
                  </button>
                  <div onPointerDown={ruler}>
                    <i
                      style={{
                        left: ((l.delay ?? 0) * 100) / length + "%",
                        width: ((l.duration ?? 600) * 100) / length + "%",
                      }}
                    />
                    {l.frames?.map((f) => (
                      <button
                        key={f.t}
                        title={"Key " + f.t + " ms"}
                        aria-label={"Key " + f.t}
                        style={{ left: (f.t * 100) / length + "%" }}
                        onPointerDown={(e) => {
                          play(false)
                          seek(f.t)
                          select([l.id])
                          const width = e.currentTarget.parentElement!.getBoundingClientRect().width
                          let pushed = false
                          drag(e, (dx) => {
                            if (!pushed) {
                              remember()
                              pushed = true
                            }
                            const t = clamp(Math.round(f.t + (dx * length) / width), 0, length)
                            if (l.frames?.some((k) => k !== f && k.t === t)) return
                            change(
                              {
                                sources: layers.map((s) =>
                                  s !== l
                                    ? s
                                    : {
                                        ...s,
                                        frames: l.frames
                                          ?.map((k) => (k === f ? { ...k, t } : k))
                                          .sort((a, b) => a.t - b.t),
                                      },
                                ),
                              },
                              false,
                            )
                            seek(t)
                          })
                        }}
                        onClick={(e) => {
                          if (!e.detail) {
                            play(false)
                            seek(f.t)
                            select([l.id])
                          }
                        }}
                      />
                    ))}
                  </div>
                </div>
              ))}
              <i
                className="sg-head"
                style={{ left: "calc(132px + (100% - 132px) * " + time / length + ")" }}
              />
            </div>
          </div>
        </section>
      )}
      <footer className="sg-foot">
        {icon("Layers panel", <PanelLeft />, () => toggle(0))}
        {icon("Inspector panel", <PanelRight />, () => toggle(1))}
        <button onClick={() => toggle(2)}>Timeline</button>
        <button aria-pressed={snap} onClick={() => magnet(!snap)}>
          Snap 8 px
        </button>
        {icon("Safe area", <Scan />, () => guide(!safe), safe)}
        <small>
          {first
            ? "X " +
              Math.round((first.x * w) / 100) +
              "　Y " +
              Math.round((first.y * h) / 100) +
              "　" +
              Math.round((first.width * w) / 100) +
              " × " +
              Math.round((first.height * h) / 100)
            : layers.length + " layers"}
        </small>
        {icon("Zoom out", <ZoomOut />, () => magnify(Math.max(0.1, zoom / 1.2)))}
        <button
          onClick={() => {
            magnify(1)
            move([0, 0])
          }}
        >
          Fit {Math.round(ratio * 100)}%
        </button>
        {icon("Zoom in", <ZoomIn />, () => magnify(Math.min(8, zoom * 1.2)))}
        {icon("Fullscreen canvas", <Maximize />, () => expand(!full), full)}
      </footer>
      {saved && (
        <div className="sg-modal">
          <section className="sg-saved">
            <button onClick={() => showSaved(false)}>Close</button>
            <SavedSources />
          </section>
        </div>
      )}
      {picker && <SourcePicker add={add} close={() => open(false)} />}
      {menu && (
        <div
          className="sg-popup"
          style={{ left: menu[0], top: menu[1] }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => context(undefined)}
        >
          {actions()}
        </div>
      )}
      {url && (
        <div className="sg-modal">
          <section>
            <b>Publish / {scene.name}</b>
            <p>
              {w} × {h} · Transparent browser source
            </p>
            {url === "publish" ? (
              <>
                <label>
                  API key if required
                  <input type="password" value={key} onChange={(e) => auth(e.target.value)} />
                </label>
                {scene.sources.some((l) => ["camera", "screen", "overlay"].includes(l.type)) && (
                  <p>
                    Camera, display capture and external overlay references stay in Studio. Only web layers
                    will be published.
                  </p>
                )}
                <button
                  className="primary"
                  disabled={!scene.sources.some((l) => !["camera", "screen", "overlay"].includes(l.type))}
                  onClick={async () => {
                    try {
                      setUrl(
                        await publish(
                          {
                            ...scene,
                            sources: scene.sources.filter(
                              (l) => !["camera", "screen", "overlay"].includes(l.type),
                            ),
                          },
                          key,
                        ),
                      )
                    } catch {
                      window.alert("Publish failed. Check access and server availability.")
                    }
                  }}
                >
                  Publish snapshot
                </button>
              </>
            ) : (
              <>
                <input aria-label="OBS URL" readOnly value={url} onFocus={(e) => e.target.select()} />
                <button onClick={() => navigator.clipboard.writeText(url)}>Copy URL</button>
                <a href={url} target="_blank" rel="noreferrer">
                  Open output
                </a>
              </>
            )}
            <button onClick={() => setUrl("")}>Close</button>
          </section>
        </div>
      )}
    </section>
  )
}
