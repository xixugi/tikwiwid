import { useEffect, useState } from "react"
import { loadLibrary, safeUrl, widgets, type Entry } from "./sourceLibrary"
import { WidgetRenderer } from "./WidgetRenderer"

const standard: Entry[] = [
  {
    id: "camera",
    kind: "camera",
    name: "Camera",
    description: "Start camera from the canvas",
    category: "Capture",
  },
  {
    id: "screen",
    kind: "screen",
    name: "Screen Capture",
    description: "Share a window or display from the canvas",
    category: "Capture",
  },
  { id: "text", kind: "text", name: "Text", description: "Text layer", category: "Standard" },
  { id: "shape", kind: "shape", name: "Shape", description: "Graphic element", category: "Standard" },
  { id: "image", kind: "image", name: "Image", description: "Image URL", category: "Standard" },
  { id: "video", kind: "video", name: "Video", description: "Video URL", category: "Standard" },
  {
    id: "browser",
    kind: "browser",
    name: "Browser Source",
    description: "Web page URL",
    category: "Standard",
  },
  { id: "audio", kind: "audio", name: "Audio", description: "Audio URL", category: "Standard" },
]

export function SourcePicker({ add, close }: { add: (entry: Entry) => void; close: () => void }) {
  const [entries, setEntries] = useState(widgets)
  const [status, setStatus] = useState("Loading libraries…")
  const [category, setCategory] = useState("All")
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState("")
  const [urls, setUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    const controller = new AbortController()
    loadLibrary(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setEntries(result.entries)
      setStatus(result.incomplete ? "Some libraries could not be loaded." : "")
    })
    return () => controller.abort()
  }, [])
  const all = [...standard, ...entries].map((e) => ({
    ...e,
    category:
      e.category === "Standard"
        ? ["image", "video", "audio"].includes(e.kind)
          ? "Media"
          : "Custom Sources"
        : e.category === "Interactive"
          ? "Interaction"
          : e.category,
  }))
  const categories = [
    ...new Set([
      "All",
      "Media",
      "Capture",
      "Alerts",
      "Chat",
      "Music",
      "Interaction",
      "Custom Sources",
      "Widget Library",
      "My Widgets",
      "Sources",
      "Media Library",
      "Overlays",
      "Soundboard",
      ...entries.map((e) => e.category),
    ]),
  ]
  const results = all.filter(
    (e) =>
      (category === "All" ||
        category === e.category ||
        (category === "Widget Library" && e.kind === "widget")) &&
      [e.name, e.description, e.category, e.widgetKind]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  const item = results.find((e) => e.id === selected) ?? results[0]
  const needsUrl = item && ["image", "video", "browser", "audio"].includes(item.kind)
  const url = item && (urls[item.id] ?? item.mediaUrl ?? "")
  const valid = item && (!needsUrl || !!safeUrl(url))
  return (
    <div
      className="source-picker-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <form
        className="source-library-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Add source"
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === "Escape") close()
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (valid)
            add({
              ...item,
              mediaUrl: safeUrl(url),
              original: item.original ? { ...item.original, mediaUrl: safeUrl(url) } : undefined,
            })
        }}
      >
        <div className="source-picker-heading">
          <div>
            <span>Source Library</span>
            <b>Add source</b>
          </div>
          <button type="button" onClick={close}>
            Close
          </button>
        </div>
        <div className="source-library-body">
          <aside className="source-categories">
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                className={category === c ? "active" : ""}
                onClick={() => {
                  setCategory(c)
                  setSearch("")
                  setSelected("")
                }}
              >
                {c}
              </button>
            ))}
          </aside>
          <div className="source-results">
            <label className="source-search">
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search sources"
              />
            </label>
            <div className="source-result-list">
              {results.map((e) => (
                <button
                  type="button"
                  key={e.id}
                  className={item?.id === e.id ? "active" : ""}
                  onClick={() => setSelected(e.id)}
                >
                  {e.widgetKind && (
                    <div className="sg-mini">
                      <WidgetRenderer kind={e.widgetKind} config={e.widgetConfig} />
                    </div>
                  )}
                  <b>{e.name}</b>
                  <span>{e.description}</span>
                  <small>{e.category}</small>
                </button>
              ))}
              {!results.length && <p>No matching sources</p>}
            </div>
          </div>
          <aside className="source-preview">
            {item && (
              <>
                <div className="source-preview-heading">
                  <span>{item.category}</span>
                  <b>{item.name}</b>
                </div>
                <div className="source-preview-render">
                  {item.widgetKind ? (
                    <WidgetRenderer kind={item.widgetKind} config={item.widgetConfig} />
                  ) : item.kind === "image" && safeUrl(url) ? (
                    <img
                      src={url}
                      alt={item.name}
                      style={{ width: "100%", height: "100%", objectFit: "contain" }}
                    />
                  ) : (
                    item.description
                  )}
                </div>
                {needsUrl && (
                  <label>
                    Source URL
                    <input
                      type="url"
                      required
                      placeholder="https://…"
                      value={url}
                      onChange={(e) => setUrls({ ...urls, [item.id]: e.target.value })}
                    />
                  </label>
                )}
              </>
            )}
          </aside>
        </div>
        <footer className="source-library-footer">
          <span role="status">{status || item?.name}</span>
          <div>
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="source-add" disabled={!valid}>
              Add to Scene
            </button>
          </div>
        </footer>
      </form>
    </div>
  )
}
