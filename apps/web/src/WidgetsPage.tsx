import { memo, useRef, useEffect, useState } from "react"
import { Grid2X2, List, Star, Search, Play, MoreHorizontal } from "lucide-react"
import {
  widgetKinds,
  widgetConfigSchema,
  defaultWidgetConfig,
  eventSourceSchema,
  type WidgetConfig,
  type WidgetKind,
  type EventSource,
} from "@tikwiwid/shared"
import { meta } from "./widgetCatalog"
import { Graphic, defaults, LayerContent, layerStyle } from "./signal/Graphic"
import { Controls } from "./signal/Controls"
import { collections, accents, makeLayer, type Scene } from "./signal/model"
import { insert, request, workspace, publish, type Instance, headers } from "./signal/workspace"
import { updateSettings } from "./studioSettings"
import { parseStudio } from "./studioRecovery"
import { AlertQueue } from "./OperationalPages"

const tabs = [
  "Discover",
  "My Widgets",
  "Templates",
  "Collections",
  "Favorites",
  "Recently Used",
  "Custom Widgets",
]
function stored(key: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "[]")
  } catch {
    return []
  }
}
function base(kind: WidgetKind, i = defaults[kind]): Instance {
  return {
    kind,
    id: kind,
    name: meta[kind].name,
    config: { ...defaultWidgetConfig, collection: collections[i], accent: accents[i] },
  }
}
const Thumbnail = memo(function Thumbnail({ entry }: { entry: Instance }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, set] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([item]) => set(item.isIntersecting), { rootMargin: "240px" })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className="sg-thumbnail">
      {visible && <Graphic kind={entry.kind} config={entry.config} test />}
    </div>
  )
})
const templates = collections.flatMap((_, i) =>
  widgetKinds.map((k) => ({ ...base(k, i), id: "template-" + i + "-" + k })),
)
export function WidgetsPage({
  go,
  alerts = false,
}: {
  go: (page: "Studio" | "Overlay Editor", id: string) => void
  alerts?: boolean
}) {
  const [tab, setTab] = useState(tabs[0]),
    [query, search] = useState(""),
    [category, cat] = useState("All"),
    [style, filter] = useState("All styles"),
    [platform, provider] = useState("All providers"),
    [sort, order] = useState("Curated")
  const [list, toggle] = useState(false),
    [items, load] = useState<Instance[]>([]),
    [mine, saveMine] = useState<Instance[]>([]),
    [selected, pick] = useState(base("alert")),
    [notice, say] = useState("Loading library…"),
    [busy, wait] = useState(false)
  const [key, auth] = useState(""),
    [protectedApi, secure] = useState(false),
    [stars, favorite] = useState(() => stored("sg-stars")),
    [recent, history] = useState(() => stored("sg-recent"))
  const [background, bg] = useState("Grid"),
    [custom, color] = useState("#33413c"),
    [photo, image] = useState(""),
    [scene, setScene] = useState<Scene>(),
    [revision, replay] = useState(0),
    [url, setUrl] = useState("")
  const { kind, config: c } = selected
  const [phase, stage] = useState("Ready")
  useEffect(() => {
    if (!revision) return
    const enter = c.enterMs ?? 450,
      total = c.durationMs,
      leave = c.exitMs ?? 350,
      delay = c.delay ?? 0
    stage(delay ? "Delay" : "Entrance")
    const ids = [
      setTimeout(() => stage("Entrance"), delay),
      setTimeout(() => stage("Hold"), delay + enter),
      setTimeout(() => stage("Exit"), delay + Math.max(0, total - leave)),
      setTimeout(() => stage("Ready"), delay + total),
    ]
    return () => ids.forEach(clearTimeout)
  }, [revision, c.delay, c.durationMs, c.enterMs, c.exitMs])
  useEffect(() => {
    let active = true
    Promise.all(
      ["widgets", "widget-instances"].map(async (path) => {
        const r = await fetch("/api/" + path)
        if (!r.ok) throw Error()
        return r.json()
      }),
    )
      .then(([d, m]) => {
        if (!active) return
        const rows = widgetKinds.map((k) => {
          const entry = base(k),
            saved = d.widgets[k] ?? entry.config
          return {
            ...entry,
            config: {
              ...entry.config,
              ...saved,
              accent:
                saved?.accent === defaultWidgetConfig.accent && !saved.collection
                  ? entry.config.accent
                  : saved.accent,
            },
          }
        })
        load(rows)
        pick(rows[0])
        secure(d.requiresKey)
        saveMine(m.instances.filter((x: Instance) => x.id !== x.kind))
        say("")
      })
      .catch(() => {
        if (active) say("Library unavailable. Reload to retry.")
      })
    workspace()
      .then((w) => {
        if (active) setScene(w.scenes.find((s) => s.id === w.selectedScene))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const all = [...items, ...mine, ...templates]
  const source =
    tab === "My Widgets"
      ? mine
      : tab === "Favorites"
        ? all.filter((x) => stars.includes(x.id))
        : tab === "Recently Used"
          ? recent.flatMap((id) => all.filter((x) => x.id === id))
          : tab === "Custom Widgets"
            ? [...mine, ...items].filter((x) => x.kind === "custom")
            : tab === "Templates" || tab === "Collections"
              ? templates
              : items
  const visible = source.filter(
    (x) =>
      (!alerts || ["alert", "tip-jar", "recent-supporter", "media-share"].includes(x.kind)) &&
      (category === "All" || category === meta[x.kind].category) &&
      (style === "All styles" || style === x.config.collection) &&
      (platform === "All providers" ||
        ((!x.config.providers?.length || x.config.providers.includes(platform as EventSource)) &&
          (platform === "tiktok" ||
            ["tip-jar", "donation-goal", "recent-supporter", "leaderboard", "alert", "event-list"].includes(
              x.kind,
            )))) &&
      [x.name, x.config.collection, meta[x.kind].category]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  if (sort === "Name") visible.sort((a, b) => a.name.localeCompare(b.name))
  const isMine = mine.some((x) => x.id === selected.id)
  const patch = (v: Partial<WidgetConfig>) => pick({ ...selected, config: { ...c, ...v } })
  function choose(x: Instance) {
    pick(x)
    say("")
    setUrl("")
    replay(0)
    stage("Ready")
  }
  function star(id: string) {
    const ids = stars.includes(id) ? stars.filter((x) => x !== id) : [...stars, id]
    favorite(ids)
    localStorage.setItem("sg-stars", JSON.stringify(ids))
  }
  async function act(action: string) {
    if (busy) return
    wait(true)
    say("")
    try {
      if (!widgetConfigSchema.safeParse(c).success) throw Error("Check URL and numeric fields")
      if (action === "preset") {
        await request("/api/widgets/" + kind, c, key, "PUT")
        load(items.map((x) => (x.kind === kind ? { ...x, config: c } : x)))
        say("Default saved")
        return
      }
      if (action === "shared" && isMine) {
        await request(
          "/api/widget-instances/" + selected.id,
          { name: selected.name, config: c },
          key,
          "PUT",
        )
        await updateSettings((data) => {
          const w = parseStudio<Scene>(data.studio_local_state)
          for (const s of w.scenes)
            for (const l of s.sources) if (l.instanceId === selected.id) l.widgetConfig = c
          return { studio_local_state: JSON.stringify(w) }
        }, headers(key))
        saveMine(mine.map((x) => (x.id === selected.id ? selected : x)))
        say("Linked sources updated")
        return
      }
      if (action === "publish") {
        const layer = makeLayer({
          kind: "widget",
          widgetKind: kind,
          widgetConfig: c,
          id: selected.id,
          name: selected.name,
          category: "",
          description: "",
        })
        setUrl(
          await publish(
            {
              id: crypto.randomUUID(),
              name: selected.name,
              sources: [{ ...layer, x: 0, y: 0, width: 100, height: 100 }],
            },
            key,
          ),
        )
        say("Browser source ready")
        return
      }
      const linked = action === "link" && isMine
      const name =
        action === "save" ? window.prompt("Widget name", selected.name + " copy")?.trim() : selected.name
      if (!name) return
      const instance: Instance = linked
        ? mine.find((x) => x.id === selected.id)!
        : (await request("/api/widget-instances", { name, kind, config: c }, key)).instance
      if (!linked) saveMine([instance, ...mine])
      if (action === "save") {
        choose(instance)
        setTab("My Widgets")
        return
      }
      const layer = makeLayer({
        id: instance.id,
        kind: "widget",
        name: instance.name,
        category: "",
        description: "",
        widgetKind: kind,
        widgetConfig: instance.config,
        instanceId: instance.id,
      })
      await insert(layer, key)
      const ids = [selected.id, ...recent.filter((id) => id !== selected.id)].slice(0, 30)
      history(ids)
      localStorage.setItem("sg-recent", JSON.stringify(ids))
      go(action === "studio" ? "Studio" : "Overlay Editor", layer.id)
    } catch (error) {
      say(error instanceof Error ? error.message : "Could not save")
    } finally {
      wait(false)
    }
  }
  const checker = background === "Grid" || background === "Scene"
  return (
    <section className={"signal sg-library" + (alerts ? " sg-alerts" : "")}>
      <header className="sg-bar">
        <b className="sg-brand">{alerts ? "Alert Designer" : "Widget Library"}</b>
        <label className="sg-search">
          <Search size={15} />
          <input placeholder="Search graphics" value={query} onChange={(e) => search(e.target.value)} />
        </label>
        <select aria-label="Provider" value={platform} onChange={(e) => provider(e.target.value)}>
          {["All providers", ...eventSourceSchema.options.filter((v) => v !== "simulator")].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Style" value={style} onChange={(e) => filter(e.target.value)}>
          {["All styles", ...collections].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <select aria-label="Sort" value={sort} onChange={(e) => order(e.target.value)}>
          <option>Curated</option>
          <option>Name</option>
        </select>
        <button aria-label="Grid" aria-pressed={!list} onClick={() => toggle(false)}>
          <Grid2X2 />
        </button>
        <button aria-label="List" aria-pressed={list} onClick={() => toggle(true)}>
          <List />
        </button>
      </header>
      <aside className="sg-rail">
        <h4>Library</h4>
        {tabs.map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              setTab(t)
              filter("All styles")
              cat("All")
              search("")
            }}
          >
            {t}
          </button>
        ))}
        <h4>{tab === "Collections" ? "Style families" : "Categories"}</h4>
        {tab === "Collections"
          ? collections.map((v, i) => (
              <button key={v} onClick={() => filter(v)} aria-pressed={style === v}>
                <i style={{ background: accents[i] }} />
                {v}
              </button>
            ))
          : [
              "All",
              ...new Set(
                items
                  .filter(
                    (x) =>
                      !alerts || ["alert", "tip-jar", "recent-supporter", "media-share"].includes(x.kind),
                  )
                  .map((x) => meta[x.kind].category),
              ),
            ].map((v) => (
              <button key={v} onClick={() => cat(v)} aria-pressed={category === v}>
                {v}
              </button>
            ))}
      </aside>
      <main className="sg-shelf">
        <div className="sg-line">
          <b>{tab}</b>
          <small>{visible.length} GRAPHICS　/　TEST PREVIEWS</small>
        </div>
        {alerts && (
          <section className="sg-designer">
            <div className="sg-line">
              <b>{selected.name}</b>
              <small>TEST / {phase.toUpperCase()}</small>
              <button onClick={() => replay((n) => n + 1)}>
                <Play />
                Play stages
              </button>
            </div>
            <div className="sg-check sg-theatre">
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  opacity: phase === "Exit" || phase === "Delay" ? 0 : 1,
                  transition: "opacity " + (c.exitMs ?? 350) + "ms",
                  transform: phase === "Exit" && c.exit === "slide" ? "translateX(35%)" : undefined,
                }}
              >
                {phase !== "Delay" && (
                  <Graphic key={revision} kind={kind} config={c} test animate={revision > 0} />
                )}
              </div>
            </div>
            <div className="sg-stages">
              {[
                ["Entrance", c.enterMs ?? 450],
                ["Hold", Math.max(0, c.durationMs - (c.enterMs ?? 450) - (c.exitMs ?? 350))],
                ["Exit", c.exitMs ?? 350],
              ].map(([label, ms]) => (
                <div key={label} style={{ flexGrow: Number(ms) }} className={phase === label ? "on" : ""}>
                  {label}　{ms}ms
                </div>
              ))}
            </div>
          </section>
        )}
        {alerts && (
          <details>
            <summary>Alert queue</summary>
            <AlertQueue />
          </details>
        )}
        {!visible.length && <p>{notice || "No graphics here. Change filters or save a widget."}</p>}
        <div className={"sg-cards" + (list ? " rows" : "")}>
          {visible.map((x) => (
            <article
              key={x.id}
              className={selected.id === x.id ? "chosen" : ""}
              onContextMenu={(e) => {
                e.preventDefault()
                choose(x)
                e.currentTarget.querySelector("details")!.open = true
              }}
            >
              <button className="sg-card" onClick={() => choose(x)}>
                <Thumbnail entry={x} />
                <div>
                  <b>{x.name}</b>
                  <small>
                    {x.config.collection ?? "Custom"} / {meta[x.kind].category}
                  </small>
                  <small>
                    {x.kind === "music"
                      ? "Metadata unavailable"
                      : x.kind === "custom"
                        ? "HTML · CSS · JS"
                        : x.config.providers?.length
                          ? x.config.providers.join(" + ")
                          : ["leaderboard", "recent-supporter", "tip-jar", "donation-goal"].includes(x.kind)
                            ? "Donations · Webhook"
                            : ["chat", "gift-goal", "viewer-count", "follower-goal"].includes(x.kind)
                              ? "TikTok LIVE"
                              : "Browser source"}{" "}
                    {x.config.entrance ? " · ▶" : ""}
                  </small>
                </div>
              </button>
              <button
                className="sg-star"
                aria-label={"Favorite " + x.name}
                aria-pressed={stars.includes(x.id)}
                onClick={() => star(x.id)}
              >
                <Star fill={stars.includes(x.id) ? "currentColor" : "none"} />
              </button>
              <details className="sg-more">
                <summary aria-label="Asset actions">
                  <MoreHorizontal />
                </summary>
                <div>
                  <button
                    onClick={() => {
                      choose(x)
                      replay((n) => n + 1)
                    }}
                  >
                    Test event
                  </button>
                  <button onClick={() => star(x.id)}>Toggle favorite</button>
                </div>
              </details>
            </article>
          ))}
        </div>
      </main>
      <aside className="sg-inspect">
        <div className="sg-line">
          <b>{selected.name}</b>
          <button onClick={() => replay((n) => n + 1)}>
            <Play />
            Test event
          </button>
        </div>
        <div
          className={"sg-large " + (checker ? "sg-check" : "")}
          style={{
            backgroundColor: checker ? undefined : background === "Custom" ? custom : background,
            backgroundImage: background === "Photo" ? "url(" + photo + ")" : undefined,
          }}
        >
          {background === "Scene" &&
            scene?.sources.map((l, i) => (
              <div key={l.id} style={{ ...layerStyle(l, 0, i), pointerEvents: "none" }}>
                <LayerContent layer={l} index={i} time={0} test />
              </div>
            ))}
          <Graphic key={revision} kind={kind} config={c} test animate={revision > 0} />
          <small>TEST</small>
        </div>
        <div className="sg-line">
          <select aria-label="Preview background" value={background} onChange={(e) => bg(e.target.value)}>
            {["Grid", "Black", "White", "Custom", "Photo", "Scene"].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
          {background === "Custom" && (
            <input type="color" value={custom} onChange={(e) => color(e.target.value)} />
          )}
          {background === "Photo" && (
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  URL.revokeObjectURL(photo)
                  image(URL.createObjectURL(f))
                }
              }}
            />
          )}
          <button onClick={() => pick({ ...selected, config: base(kind).config })}>Reset</button>
        </div>
        <div className="sg-actions">
          <button disabled={busy} className="primary" onClick={() => act("overlay")}>
            Add to Overlay
          </button>
          <button disabled={busy} onClick={() => act("studio")}>
            Add to Studio
          </button>
        </div>
        <small>{scene?.name ?? "Active scene"}　/　Independent copy</small>
        {protectedApi && (
          <label>
            API key
            <input type="password" value={key} onChange={(e) => auth(e.target.value)} />
          </label>
        )}
        <div role="status">{notice}</div>
        {url && (
          <div>
            <label>
              OBS URL
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
            <button
              onClick={() =>
                navigator.clipboard
                  .writeText(url)
                  .then(() => say("URL copied"))
                  .catch(() => say("Select the URL to copy"))
              }
            >
              Copy URL
            </button>
            <a href={url} target="_blank" rel="noreferrer">
              Open output
            </a>
          </div>
        )}
        <Controls kind={kind} config={c} patch={patch} />
        <div className="sg-wrap">
          <button onClick={() => act("save")}>Save as custom widget</button>
          <button onClick={() => act("preset")}>Save default</button>
          <button onClick={() => act("publish")}>Publish browser source</button>
          {isMine && (
            <>
              <button
                onClick={async () => {
                  if (
                    !window.confirm("Remove this saved widget? Existing layers keep their configuration.")
                  )
                    return
                  try {
                    const r = await fetch("/api/widget-instances/" + selected.id, {
                      method: "DELETE",
                      headers: headers(key),
                    })
                    if (!r.ok) throw Error()
                    saveMine(mine.filter((x) => x.id !== selected.id))
                    choose(items[0])
                  } catch {
                    say("Could not remove widget")
                  }
                }}
              >
                Delete saved widget
              </button>
              <button onClick={() => act("shared")}>Update all linked sources</button>
              <button onClick={() => act("link")}>Link saved version to overlay</button>
            </>
          )}
        </div>
      </aside>
    </section>
  )
}
