import type { WidgetConfig, WidgetKind } from "@tikwiwid/shared"

export function WidgetRenderer({
  kind,
  config,
  mode = "editor",
}: {
  kind: WidgetKind
  config?: WidgetConfig
  mode?: "editor" | "test" | "live"
}) {
  const accent = config?.accent || "#36cfa0"
  const style = {
    "--widget-accent": accent,
    "--widget-font-size": `${config?.fontSize || 22}px`,
  } as React.CSSProperties

  if (kind === "chat") {
    return (
      <div className="shared-widget shared-chat" style={style}>
        {mode !== "live" && (
          <div className="shared-empty-outline">
            <b>Chat Box</b>
            <span>Chat provider not connected</span>
          </div>
        )}
      </div>
    )
  }
  if (kind === "tip-jar") {
    return (
      <div className="shared-widget shared-donation" style={style}>
        {mode !== "live" && (
          <div className="shared-empty-outline">
            <b>Donation Alert</b>
            <span>Waiting for live donation events</span>
          </div>
        )}
      </div>
    )
  }
  if (kind === "donation-goal" || kind === "follower-goal" || kind === "subscriber-goal") {
    const label = kind === "donation-goal" ? "Donation goal" : kind === "follower-goal" ? "Follower goal" : "Subscriber goal"
    return (
      <div className="shared-widget shared-goal" style={style}>
        <div><b>{label}</b><span>0 / —</span></div>
        <div className="shared-goal-track"><i style={{ width: "0%" }} /></div>
      </div>
    )
  }
  if (kind === "event-list") {
    return (
      <div className="shared-widget shared-event-list" style={style}>
        <b>Recent activity</b>
        <span>{mode === "live" ? "" : "Waiting for live events"}</span>
      </div>
    )
  }
  if (kind === "media-share") {
    return (
      <div className="shared-widget shared-media" style={style}>
        <b>Media Share</b>
        <span>{mode === "live" ? "" : "No approved media queued"}</span>
      </div>
    )
  }
  if (kind === "viewer-count") {
    return (
      <div className="shared-widget shared-count" style={style}>
        <i /> <b>{mode === "live" ? "—" : "Unavailable"}</b>
      </div>
    )
  }
  return (
    <div className="shared-widget shared-basic" style={style}>
      <b>{kind.replace("-", " ")}</b>
      {mode !== "live" && <span>Editor preview</span>}
    </div>
  )
}
