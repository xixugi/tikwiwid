import {Output} from "./Output"
import {Graphic} from "../../web/src/signal/Graphic"
import "@fontsource-variable/inter"
import "./overlay.css"
import { appEventSchema, widgetKindSchema, widgetConfigSchema, type AppEvent, type WidgetConfig, type WidgetKind } from "@tikwiwid/shared"
import { useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import type { OverlayAlertCommand } from "@tikwiwid/shared"
import { AlertBox } from "./components/AlertBox"
import { overlayWebSocketUrl, parseOverlayPacket } from "./lib/overlay-socket"

function eventName(event: AppEvent) {
  return event.user?.nickname || event.user?.username || ("donorName" in event ? event.donorName : "Penonton")
}

function WidgetPreview({ kind, config, events }: { kind: WidgetKind; config?: WidgetConfig; events: AppEvent[] }) {
  const accent = config?.accent || "#a78bfa"

  if (kind === "custom") {
    const srcDoc = `<!doctype html><style>*{box-sizing:border-box}html,body{margin:0;background:transparent;color:white;font-family:Inter,Arial,sans-serif}${config?.customCss || ""}</style>${config?.customHtml || "<div style='padding:24px'>Custom widget</div>"}<script>${config?.customJs || ""}<\/script>`
    return <iframe className="custom-widget" title="Custom widget" sandbox="allow-scripts" srcDoc={srcDoc} />
  }

  if (kind === "chat") {
    const chats = events.filter((event): event is Extract<AppEvent, { type: "chat" }> => event.type === "chat").slice(-6)
    const display = chats.length ? chats : [{ id: "demo", type: "chat" as const, source: "simulator" as const, timestamp: Date.now(), user: { id: "demo", username: "nara", nickname: "Nara" }, message: "Overlay ini terlihat keren!" }]
    return <div className="chat-stack">{display.map((event) => <article className="chat-message" style={{ borderColor: accent }} key={event.id}><b>{eventName(event)}</b><span>{event.message}</span></article>)}</div>
  }

  if (kind === "event-list") {
    const display = events.slice(-5).reverse()
    return <div className="event-list"><header><i /> Aktivitas terbaru</header>{(display.length ? display : [{ id: "demo", type: "chat", source: "simulator", timestamp: Date.now(), user: { id: "demo", username: "nara", nickname: "Nara" }, message: "Mengirim pesan" } as AppEvent]).map((event) => <article key={event.id}><b>{eventName(event)}</b><span>{event.type}</span></article>)}</div>
  }

  if (kind === "donation-goal" || kind === "follower-goal" || kind === "subscriber-goal") {
    const title = kind === "donation-goal" ? "Donasi stream" : kind === "follower-goal" ? "Target follower" : "Target subscriber"
    const value = kind === "donation-goal" ? "Rp725K" : kind === "follower-goal" ? "725" : "48"
    const target = kind === "donation-goal" ? "Rp1Jt" : kind === "follower-goal" ? "1K" : "100"
    return (
      <div className={`goal-card goal-${kind}`} style={{ "--accent": accent } as React.CSSProperties}>
        <div className="goal-heading"><div><span>{kind === "donation-goal" ? "LIVE FUND" : "COMMUNITY GOAL"}</span><b>{title}</b></div><strong>{kind === "donation-goal" ? "72%" : "73%"}</strong></div>
        <div className="goal-track"><i /></div>
        <div className="goal-values"><b>{value}</b><span>dari {target}</span></div>
      </div>
    )
  }

  if (kind === "tip-jar") {
    const donation = events.findLast((event) => event.type === "donation")
    const donor = donation?.type === "donation" ? donation.donorName : "Nara"
    const amount = donation?.type === "donation"
      ? new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(donation.amount)
      : "Rp50.000"
    const message = donation?.type === "donation" ? donation.message || "Terima kasih sudah menonton!" : "Semangat terus, kontennya keren!"
    const preset = config?.preset || "Classic Donation"
    return (
      <div className={`tip-jar donation-notification preset-${preset.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} style={{ "--accent": accent } as React.CSSProperties}>
        <div className="donation-accent" aria-hidden="true" />
        <div className="donation-avatar" aria-hidden="true">{donor.charAt(0).toUpperCase()}</div>
        <div className="donation-content">
          <div className="donation-kicker"><i /> DONASI BARU</div>
          <div className="donation-title"><b>{donor}</b><span>mengirim dukungan</span></div>
          <strong className="donation-amount">{amount}</strong>
          <p>{message}</p>
        </div>
        <div className="donation-shimmer" aria-hidden="true" />
      </div>
    )
  }
  if (kind === "stream-boss") return <div className="boss-card" style={{ "--accent": accent } as React.CSSProperties}><div className="boss-top"><b>STREAM BOSS</b><span>LV. 12</span></div><div className="boss-avatar">B</div><div className="boss-track"><i /></div><small>72.5K / 100K damage</small></div>
  if (kind === "media-share") {
    if (config?.mediaType === "video" && config.mediaUrl) {
      return (
        <div className="media-share media-share-live" style={{ "--accent": accent } as React.CSSProperties}>
          <video src={config.mediaUrl} controls autoPlay muted playsInline />
          <div className="media-details"><div className="media-label"><i /> NOW PLAYING</div><b>Viewer media</b><span>Submitted by Nara</span></div>
        </div>
      )
    }
    if (config?.mediaType === "audio" && config.mediaUrl) {
      return (
        <div className="media-share media-share-live" style={{ "--accent": accent } as React.CSSProperties}>
          <audio src={config.mediaUrl} controls autoPlay />
          <div className="media-details"><div className="media-label"><i /> NOW PLAYING</div><b>Viewer audio</b><span>Submitted by Nara</span></div>
        </div>
      )
    }
    return (
      <div className="media-share" style={{ "--accent": accent } as React.CSSProperties}>
        <div className="media-cover"><div className="media-cover-grid" /><span>▶</span></div>
        <div className="media-details">
          <div className="media-label"><i /> SEKARANG DIPUTAR</div>
          <b>Midnight Drive</b>
          <span>Requested by Nara</span>
          <div className="media-progress"><i /></div>
        </div>
        <div className="media-queue"><span>ANTRIAN</span><b>03</b></div>
      </div>
    )
  }
  if (kind === "polling") return <div className="poll-card" style={{ "--accent": accent } as React.CSSProperties}><b>Game berikutnya?</b>{[["Valorant",68],["Minecraft",21],["Just Chatting",11]].map(([name,value]) => <div className="poll-row" key={String(name)}><span>{name}</span><i style={{ width: `${value}%` }} /><em>{value}%</em></div>)}</div>
  if (kind === "viewer-count") return <div className="viewer-count" style={{ "--accent": accent } as React.CSSProperties}><i /><div><b>1,284</b><span>penonton</span></div></div>
  if (kind === "sponsor-banner") {
    return (
      <div className="sponsor-banner" style={{ "--accent": accent } as React.CSSProperties}>
        <div className="sponsor-mark">N</div>
        <div className="sponsor-copy"><span>PARTNER RESMI</span><b>NOVA</b></div>
        <div className="sponsor-rule" />
        <small>Powering every moment</small>
      </div>
    )
  }

  const alertEvent = events.find((event) => event.type === "donation" || event.type === "gift" || event.type === "follow" || event.type === "subscribe")
  const title = alertEvent ? eventName(alertEvent) : "Nara"
  const text = alertEvent?.type === "donation"
    ? `baru saja berdonasi Rp${alertEvent.amount.toLocaleString("id-ID")}`
    : alertEvent?.type === "gift"
      ? `mengirim ${alertEvent.gift.name} ×${alertEvent.count}`
      : alertEvent?.type === "subscribe"
        ? "baru saja berlangganan!"
        : "baru saja mengikuti!"
  return <div className="alert-card" style={{ "--accent": accent } as React.CSSProperties}><div className="alert-icon">✦</div><div><b>{title}</b><span>{text}</span></div></div>
}

function Overlay() {
  const params = useMemo(() => new URLSearchParams(location.search), [])
  const kindResult = widgetKindSchema.safeParse(params.get("widget"))
  const kind = kindResult.success ? kindResult.data : "alert"
  const token = params.get("token")
  const preview = params.get("preview") === "1"
  const [config, setConfig] = useState<WidgetConfig>()
  const [events, setEvents] = useState<AppEvent[]>([])
  const [previewVisible, setPreviewVisible] = useState(true)
  const [liveVisible, setLiveVisible] = useState(false)
  const [previewExiting, setPreviewExiting] = useState(false)
  const [liveExiting, setLiveExiting] = useState(false)
  const previewAccent = params.get("accent") || undefined
  const previewPreset = params.get("preset") || undefined
  const previewFontSize = Number(params.get("fontSize"))
  const previewDurationMs = Number(params.get("durationMs"))
  const previewBackground = params.get("background") || undefined
  const previewTextColor = params.get("textColor") || undefined
  const previewRadius = Number(params.get("radius"))
  const previewPadding = Number(params.get("padding"))
  const previewEntrance = params.get("entrance") || undefined
  const previewExit = params.get("exit") || undefined

  const effectiveConfig = useMemo(() => {
    if (!config) return undefined
    return {
      ...config,
      ...(preview && /^#[a-fA-F0-9]{6}$/.test(previewAccent || "") ? { accent: previewAccent! } : {}),
      ...(preview && previewPreset ? { preset: previewPreset } : {}),
      ...(preview && previewFontSize >= 12 && previewFontSize <= 64 ? { fontSize: previewFontSize } : {}),
      ...(preview && previewDurationMs >= 1000 && previewDurationMs <= 60000 ? { durationMs: previewDurationMs } : {}),
      ...(preview && /^#[a-fA-F0-9]{6}$/.test(previewBackground || "") ? { background: previewBackground } : {}),
      ...(preview && /^#[a-fA-F0-9]{6}$/.test(previewTextColor || "") ? { textColor: previewTextColor } : {}),
      ...(preview && previewRadius >= 0 && previewRadius <= 32 ? { radius: previewRadius } : {}),
      ...(preview && previewPadding >= 0 && previewPadding <= 48 ? { padding: previewPadding } : {}),
      ...(preview && ["fade", "slide", "pop"].includes(previewEntrance || "") ? { entrance: previewEntrance as "fade" | "slide" | "pop" } : {}),
      ...(preview && ["fade", "slide"].includes(previewExit || "") ? { exit: previewExit as "fade" | "slide" } : {}),
    }
  }, [config, preview, previewAccent, previewPreset, previewFontSize, previewDurationMs, previewBackground, previewTextColor, previewRadius, previewPadding, previewEntrance, previewExit])

  useEffect(() => {
    if (!token) return
    const url = new URL("/ws", location.href)
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:"
    url.search = new URLSearchParams({ channel: "overlay", widget: kind, token, preview: preview ? "1" : "0" }).toString()
    let stopped = false
    let socket: WebSocket
    let retry = 500
    let reconnect = 0
    const connect = () => {
      socket = new WebSocket(url)
      socket.onmessage = (message) => {
        const packet = JSON.parse(message.data)
        if (packet.type === "widget_config" && packet.widget === kind) {
          const parsed = widgetConfigSchema.safeParse(packet.config)
          if (parsed.success) setConfig(parsed.data)
        }
        if (packet.type === "event") {
          const parsed = appEventSchema.safeParse(packet.event)
          if (parsed.success) setEvents((current) => [...current.slice(-19), parsed.data])
        }
      }
      socket.onclose = (close) => {
        if (stopped || close.code === 1008) return
        reconnect = window.setTimeout(connect, retry)
        retry = Math.min(10000, retry * 2)
      }
    }
    connect()
    return () => { stopped = true; window.clearTimeout(reconnect); socket?.close() }
  }, [kind, token, preview])

  useEffect(() => {
    if (!preview || kind !== "alert") return
    setPreviewVisible(true)
    setPreviewExiting(false)
    const duration = effectiveConfig?.durationMs || previewDurationMs || 5000
    const exitAt = window.setTimeout(() => setPreviewExiting(true), Math.max(0, duration - 260))
    const hiddenAt = window.setTimeout(() => setPreviewVisible(false), duration)
    return () => { window.clearTimeout(exitAt); window.clearTimeout(hiddenAt) }
  }, [preview, kind, effectiveConfig?.durationMs, previewDurationMs, previewAccent, previewFontSize])

  useEffect(() => {
    if (preview || kind !== "alert" || events.length === 0) return
    setLiveVisible(true)
    setLiveExiting(false)
    const duration = effectiveConfig?.durationMs || 5000
    const exitAt = window.setTimeout(() => setLiveExiting(true), Math.max(0, duration - 260))
    const hiddenAt = window.setTimeout(() => setLiveVisible(false), duration)
    return () => { window.clearTimeout(exitAt); window.clearTimeout(hiddenAt) }
  }, [events, preview, kind, effectiveConfig?.durationMs])

  if (!token && !preview) return <main className="overlay-empty">Token diperlukan</main>
  if (!effectiveConfig?.enabled && !preview) return null
  if (preview && kind === "alert" && !previewVisible) return null
  if (!preview && kind === "alert" && !liveVisible) return null
  return (
    <main
      className={`overlay-root widget-${kind}`}
      data-exiting={previewExiting || liveExiting ? "true" : "false"}
      data-entrance={effectiveConfig?.entrance || previewEntrance || "fade"}
      data-exit={effectiveConfig?.exit || previewExit || "fade"}
      style={{
        fontSize: `${effectiveConfig?.fontSize || previewFontSize || 22}px`,
        "--accent": effectiveConfig?.accent || previewAccent || "#a78bfa",
        "--widget-background": effectiveConfig?.background || previewBackground || "#17181b",
        "--widget-text": effectiveConfig?.textColor || previewTextColor || "#edeef0",
        "--widget-radius": `${effectiveConfig?.radius ?? (previewRadius || 8)}px`,
        "--widget-padding": `${effectiveConfig?.padding ?? (previewPadding || 12)}px`,
      } as React.CSSProperties}
    >
      {preview&&<small style={{position:"absolute",top:8,left:8}}>TEST PREVIEW</small>}
      {(!preview||effectiveConfig?.collection) ? <Graphic kind={kind} config={effectiveConfig} events={events} test={preview} animate/> : <WidgetPreview kind={kind} config={effectiveConfig} events={events} />}
    </main>
  )
}

createRoot(document.getElementById("root")!).render(new URLSearchParams(location.search).has("composition")?<Output/>:<Overlay />)
