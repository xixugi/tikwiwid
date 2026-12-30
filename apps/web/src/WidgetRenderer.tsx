import type { WidgetKind, WidgetConfig } from "@tikwiwid/shared"
import { Graphic } from "./signal/Graphic"
export function WidgetRenderer({
  kind,
  config,
  mode = "editor",
}: {
  kind: WidgetKind
  config?: WidgetConfig
  mode?: "editor" | "live" | "test"
}) {
  return (
    <div style={{ height: "100%", width: "100%", position: "relative" }}>
      <Graphic kind={kind} config={config} test={mode !== "live"} />
      {mode !== "live" && (
        <small
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            font: "9px monospace",
            background: "#111214",
            color: "white",
          }}
        >
          TEST
        </small>
      )}
    </div>
  )
}
