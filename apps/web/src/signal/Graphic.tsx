import type { CSSProperties } from "react"
import type { AppEvent, WidgetConfig, WidgetKind } from "@tikwiwid/shared"
import { meta } from "../widgetCatalog"
import { accents, collections, pose, type Layer } from "./model"
import "./graphics.css"

export const variants = (kind: WidgetKind) =>
  kind === "chat"
    ? ["Floating", "Editorial", "Esports", "Bubbles", "Ticker", "Transparent", "Terminal"]
    : kind === "music"
      ? ["Strip", "Cover", "Ticker", "Vinyl", "Vertical", "Visualizer", "Queue", "Progress"]
      : kind.endsWith("goal")
        ? ["Bar", "Vertical", "Counter", "Milestones"]
        : ["Lower third", "Cinematic", "Compact", "Floating", "Character", "Editorial", "Ticker", "Corner"]
export const defaults: Record<WidgetKind, number> = {
  alert: 0,
  chat: 4,
  "donation-goal": 5,
  "event-list": 1,
  "tip-jar": 2,
  "gift-goal": 3,
  "subscriber-goal": 7,
  "follower-goal": 0,
  music: 7,
  leaderboard: 6,
  "recent-supporter": 1,
  "stream-boss": 3,
  polling: 4,
  "sponsor-banner": 6,
  "media-share": 2,
  "viewer-count": 5,
  custom: 0,
}
export function matching(kind: WidgetKind, c: Partial<WidgetConfig>, events: AppEvent[]) {
  return events.filter(
    (e) =>
      (!c.providers?.length || c.providers.includes(e.source)) &&
      (!c.binding || c.binding === "all" || e.type === c.binding) &&
      (kind === "chat"
        ? e.type === "chat"
        : kind === "alert"
          ? e.type !== "viewer_count" && e.type !== "chat"
          : kind === "viewer-count"
            ? e.type === "viewer_count"
            : ["tip-jar", "donation-goal", "leaderboard", "recent-supporter"].includes(kind)
              ? e.type === "donation"
              : kind === "gift-goal" || kind === "stream-boss"
                ? e.type === "gift"
                : kind === "subscriber-goal"
                  ? e.type === "subscribe"
                  : kind === "follower-goal"
                    ? e.type === "follow"
                    : kind === "event-list"),
  )
}
const who = (e: AppEvent) =>
  e.type === "donation" ? e.donorName : e.user?.nickname || e.user?.username || e.source
const money = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(
    value,
  )
const what = (e: AppEvent) =>
  e.type === "gift"
    ? e.gift.name + " ×" + e.count
    : e.type === "donation"
      ? money(e.amount)
      : e.type === "chat"
        ? e.message
        : e.type === "viewer_count"
          ? String(e.count)
          : e.type === "follow"
            ? "Follow"
            : "Subscription"
export function Graphic({
  kind,
  config: c = {},
  events = [],
  test = false,
  now = Date.now(),
  animate = false,
}: {
  kind: WidgetKind
  config?: Partial<WidgetConfig>
  events?: AppEvent[]
  test?: boolean
  now?: number
  animate?: boolean
}) {
  const collection = c.collection ?? collections[defaults[kind]] ?? "Signal",
    i = collections.indexOf(collection)
  const v = c.variant ?? variants(kind)[0]
  const list = matching(kind, c, events).filter(
    (e) => kind !== "chat" || !c.lifetime || now - e.timestamp < c.lifetime,
  )
  const e = list.at(-1)
  const alert = kind === "alert" || kind === "tip-jar"
  const age = e ? now - e.timestamp - (c.delay ?? 0) : 0
  if (
    !test &&
    (c.enabled === false ||
      (!e && (alert || c.onlyWithData)) ||
      (alert && (age < 0 || age >= (c.durationMs ?? 5000))))
  )
    return null
  const title = meta[kind]?.name ?? "Widget"
  const donor = e ? who(e) : test ? "Mika Sato" : "—"
  const amount = e
    ? what(e)
    : test
      ? kind === "tip-jar" || kind === "recent-supporter" || c.binding === "donation"
        ? "Rp50.000"
        : c.binding === "follow"
          ? "Follow"
          : c.binding === "subscribe"
            ? "Subscription"
            : "Rose ×12"
      : ""
  const event = e?.type ?? c.binding ?? "gift"
  const label = event === "all" ? "gift" : event
  const text = (c.messageTemplate || "{name}")
    .replaceAll("{name}", donor)
    .replaceAll("{event}", label)
    .replaceAll("{amount}", amount)
  const art = c.artwork || (e?.type === "gift" ? e.gift.imageUrl : undefined)
  const messages = list.slice(-(c.maxMessages ?? 6)).map((m) => [who(m), what(m), m.source])
  const people = new Map<string, number>()
  for (const m of list) if (m.type === "donation") people.set(who(m), (people.get(who(m)) ?? 0) + m.amount)
  const ranks = test
    ? [
        ["Sora", "Rp80.000"],
        ["Mika", "Rp50.000"],
        ["Niko", "Rp12.000"],
      ]
    : Array.from(people)
        .sort((a, b) => b[1] - a[1])
        .map(([n, a]) => [n, money(a)])
  const total = test
    ? kind === "donation-goal"
      ? 680000
      : 68
    : list.reduce((n, m) => n + (m.type === "donation" ? m.amount : m.type === "gift" ? m.count : 1), 0)
  const target = c.target ?? (kind === "donation-goal" ? 1000000 : 100)
  const fmt = (n: number) => (kind === "donation-goal" ? money(n) : n.toLocaleString())
  const progress = Math.min(100, (100 * total) / target)
  const style = {
    "--ink": c.accent ?? accents[i],
    "--size": (c.fontSize ?? 22) / 22,
    "--enter": (c.enterMs ?? 450) + "ms",
    "--wait": (c.delay ?? 0) + "ms",
    background: c.background,
    color: c.textColor,
    borderRadius: c.radius,
    padding: c.padding,
  } as CSSProperties
  let body
  if (kind === "chat" || kind === "event-list") {
    const rows = test
      ? kind === "chat"
        ? [
            ["Nara", "Love this setup!", "LIVE"],
            ["Jin", "One more round?", "CHAT"],
            ["Kai", "Let's go!", "MOD"],
          ]
        : [
            ["Nara", "Follow", "01"],
            ["Jin", "Rose ×3", "02"],
            ["Kai", "Subscription", "03"],
          ]
      : messages
    body = (
      <div className="sg-feed">
        {rows.length
          ? rows.map(([name, msg, platform], j) => (
              <div key={j}>
                <small>{platform}</small>
                <strong>{name}</strong>
                <span>{msg}</span>
              </div>
            ))
          : "Waiting for events"}
      </div>
    )
  } else if (kind.endsWith("goal") || kind === "stream-boss") {
    body = (
      <div className="sg-goal">
        <small>{title}</small>
        <strong>
          {fmt(total)} <em>/ {fmt(target)}</em>
        </strong>
        <div>
          <i style={{ width: progress + "%" }} />
        </div>
      </div>
    )
  } else if (kind === "leaderboard") {
    body = (
      <div className="sg-feed">
        <small>TOP SUPPORTERS</small>
        {ranks.length
          ? ranks.slice(0, 4).map(([n, a], j) => (
              <div key={j}>
                <strong>0{j + 1}</strong>
                {n}
                <span>{a}</span>
              </div>
            ))
          : "Waiting for donations"}
      </div>
    )
  } else if (kind === "music") {
    body = (
      <div className="sg-music">
        <i />
        <div>
          <small>NOW PLAYING</small>
          <strong>No track connected</strong>
          <span>{v} / Metadata required</span>
        </div>
      </div>
    )
  } else if (kind === "viewer-count") {
    body = (
      <div className="sg-count">
        <i /> {e ? amount : test ? "1,284" : "—"} <small>VIEWERS</small>
      </div>
    )
  } else if (kind === "custom" && c.customHtml) {
    body = (
      <iframe
        sandbox="allow-scripts"
        title="Custom widget"
        srcDoc={
          "<style>body{color:white;margin:0}" +
          (c.customCss ?? "") +
          "</style>" +
          c.customHtml +
          "<script>" +
          (c.customJs ?? "") +
          "</script>"
        }
      />
    )
  } else if (kind === "media-share" && c.mediaUrl) {
    body =
      c.mediaType === "audio" ? (
        <div className="sg-title">
          <small>Media share</small>
          <strong>{c.messageTemplate || "Audio source"}</strong>
          {!test && <audio src={c.mediaUrl} autoPlay />}
        </div>
      ) : (
        <video
          src={c.mediaUrl}
          autoPlay={!test || animate}
          muted={test}
          playsInline
          style={{ maxWidth: "100%", maxHeight: "90cqh" }}
        />
      )
  } else if (
    kind === "polling" ||
    kind === "sponsor-banner" ||
    kind === "media-share" ||
    kind === "custom"
  ) {
    body = (
      <div className="sg-title">
        <small>{title}</small>
        <strong>
          {c.messageTemplate ||
            (kind === "sponsor-banner"
              ? "Your brand"
              : kind === "custom"
                ? "<HTML />"
                : kind === "polling"
                  ? "No active poll"
                  : "Queue empty")}
        </strong>
        {kind === "polling" && <span>01 ━━━　02 ━━━</span>}
      </div>
    )
  } else {
    body = (
      <>
        {c.mediaUrl && c.mediaType === "video" && animate && (
          <video
            muted
            playsInline
            autoPlay
            src={c.mediaUrl}
            style={{ maxWidth: "32%", maxHeight: "76cqh" }}
          />
        )}
        {art && <img src={art} alt="" />}
        {v === "Character" && <b className="sg-face">◕‿◕</b>}
        <div className="sg-title">
          <small>
            {e?.source ?? (test ? "TEST" : "LIVE")}　/　{kind === "alert" ? label : title}
          </small>
          <strong>{text}</strong>
          <span>
            {amount} {e?.type === "donation" && e.message}
          </span>
        </div>
      </>
    )
  }
  const leaving = !test && alert && age > (c.durationMs ?? 5000) - (c.exitMs ?? 350)
  return (
    <div
      className="sg-graphic"
      data-style={collection}
      data-layout={v}
      data-motion={animate ? (c.entrance ?? collection) : ""}
      style={{
        opacity: leaving ? 0 : 1,
        transform: leaving && c.exit === "slide" ? "translateX(20%)" : "",
        transition: "opacity " + (c.exitMs ?? 350) + "ms,transform " + (c.exitMs ?? 350) + "ms",
      }}
    >
      <div key={alert ? e?.id : undefined} className="sg-art" style={style}>
        {body}
      </div>
    </div>
  )
}
export function layerStyle(l: Layer, t: number, index: number): CSSProperties {
  const p = pose(l, t, index)
  return {
    position: "absolute",
    left: p.x + "%",
    top: p.y + "%",
    width: l.width + "%",
    height: l.height + "%",
    transform: "rotate(" + p.rotation + "deg) scale(" + p.scale / 100 + ")",
    transformOrigin: l.anchor ?? "center",
    opacity: p.visible ? p.opacity / 100 : 0,
    mixBlendMode: l.blend,
    filter: p.blur ? "blur(" + p.blur + "px)" : undefined,
  }
}
export function LayerContent({
  layer: l,
  time,
  index,
  events,
  test,
  now,
  animate,
}: {
  layer: Layer
  time: number
  index: number
  events?: AppEvent[]
  test?: boolean
  now?: number
  animate?: boolean
}) {
  const p = pose(l, time, index)
  const style: CSSProperties = {
    width: "100%",
    height: "100%",
    boxSizing: "border-box",
    whiteSpace: "pre-wrap",
    overflow: l.clip ? "hidden" : "visible",
    clipPath: p.reveal < 100 ? "inset(0 " + (100 - p.reveal) + "% 0 0)" : undefined,
    color: p.color,
    background: l.type === "shape" ? p.color : l.fill,
    padding: l.pad,
    borderRadius: l.radius,
    border: l.stroke ? l.stroke + "px solid " + (l.borderColor ?? "white") : undefined,
    boxShadow: l.shadow ? "0 8px 24px #0006" : undefined,
    fontFamily: l.fontFamily,
    fontSize: l.fontSize ?? 42,
    fontWeight: l.weight ?? 700,
    letterSpacing: l.tracking,
    lineHeight: l.leading ?? 1.1,
    textAlign: l.align,
    textTransform: l.caps ? "uppercase" : "none",
    WebkitTextStroke: l.outline ? l.outline + "px black" : undefined,
  }
  return (
    <div style={style}>
      {l.widgetKind ? (
        <Graphic
          kind={l.widgetKind}
          config={l.widgetConfig}
          events={events}
          test={test}
          now={now}
          animate={animate}
        />
      ) : l.type === "text" ? (
        l.text
      ) : l.type === "image" ? (
        <img style={{ width: "100%", height: "100%", objectFit: "contain" }} src={l.mediaUrl} />
      ) : l.type === "video" ? (
        <video style={{ width: "100%", height: "100%" }} autoPlay muted playsInline loop src={l.mediaUrl} />
      ) : l.type === "browser" ? (
        <iframe
          sandbox="allow-scripts"
          title={l.name}
          style={{ border: 0, width: "100%", height: "100%" }}
          src={l.mediaUrl}
        />
      ) : l.type === "audio" ? (
        <audio controls={!!test} autoPlay={!test && p.visible} muted={!p.visible} src={l.mediaUrl} />
      ) : l.type !== "shape" && test ? (
        l.name
      ) : null}
    </div>
  )
}
