import { defaultWidgetConfig } from "@tikwiwid/shared"
import { Choice, Controls, Field } from "./Controls"
import { effects, type Layer } from "./model"
export function Inspector({
  l,
  w,
  h,
  change,
}: {
  l: Layer
  w: number
  h: number
  change: (p: Partial<Layer>) => void
}) {
  function num(key: keyof Layer, label: string, value: number, min = 0, max = 1000, step = 1) {
    return (
      <Field
        label={label}
        value={value}
        min={min}
        max={max}
        step={step}
        set={(v) => change({ [key]: v })}
      />
    )
  }
  function check(key: keyof Layer, label: string) {
    return (
      <label>
        {label}
        <input type="checkbox" checked={!!l[key]} onChange={(e) => change({ [key]: e.target.checked })} />
      </label>
    )
  }
  function color(key: keyof Layer, label: string) {
    return (
      <label>
        {label}
        <input
          type="color"
          value={String(l[key] ?? "#ffffff")}
          onChange={(e) => change({ [key]: e.target.value })}
        />
      </label>
    )
  }
  return (
    <>
      <label>
        Layer
        <input value={l.name} onChange={(e) => change({ name: e.target.value })} />
      </label>
      <details open>
        <summary>Transform</summary>
        <div className="sg-pair">
          {(["x", "y", "width", "height"] as const).map((k, i) => {
            const size = i % 2 ? h : w
            return (
              <Field
                key={k}
                label={["X", "Y", "W", "H"][i]}
                value={(l[k] * size) / 100}
                min={i < 2 ? -10000 : 1}
                set={(v) => {
                  const n = (v * 100) / size
                  change({
                    [k]: n,
                    ...(i >= 2 && l.ratio
                      ? { width: (l.width * n) / l[k], height: (l.height * n) / l[k] }
                      : {}),
                  })
                }}
              />
            )
          })}
          {num("rotation", "Angle", l.rotation ?? 0, -3600, 3600)}
          {num("scale", "Scale %", l.scale ?? 100, 1)}
          {num("opacity", "Alpha", l.opacity ?? 100, 0, 100)}
          {check("ratio", "Lock ratio")}
        </div>
        <Choice
          label="Origin"
          value={l.anchor ?? "center"}
          items={["center", "top left", "top right", "bottom left", "bottom right"]}
          set={(anchor) => change({ anchor })}
        />
      </details>
      {l.type === "text" && (
        <details open>
          <summary>Typography</summary>
          <textarea aria-label="Text" value={l.text} onChange={(e) => change({ text: e.target.value })} />
          <Choice
            label="Typeface"
            value={l.fontFamily ?? "Inter Variable"}
            items={["Inter Variable", "Arial", "Georgia", "monospace", "Impact"]}
            set={(fontFamily) => change({ fontFamily })}
          />
          <div className="sg-pair">
            {num("fontSize", "Size", l.fontSize ?? 42, 1)}
            {num("weight", "Weight", l.weight ?? 700, 100, 900, 100)}
            {num("tracking", "Spacing", l.tracking ?? 0, -20, 100)}
            {num("leading", "Line", l.leading ?? 1.1, 0.1, 5, 0.1)}
            {num("outline", "Outline", l.outline ?? 0)}
            {check("caps", "Caps")}
          </div>
          <Choice
            label="Align"
            value={l.align ?? "left"}
            items={["left", "center", "right"]}
            set={(v) => change({ align: v as Layer["align"] })}
          />
        </details>
      )}
      {l.mediaUrl !== undefined && (
        <label>
          URL
          <input value={l.mediaUrl} onChange={(e) => change({ mediaUrl: e.target.value })} />
        </label>
      )}
      {l.widgetKind && (
        <>
          <small>{l.instanceId ? "Linked · editing here detaches this copy" : "Independent widget"}</small>
          <Controls
            kind={l.widgetKind}
            config={l.widgetConfig ?? defaultWidgetConfig}
            patch={(p) =>
              change({
                instanceId: undefined,
                widgetConfig: { ...defaultWidgetConfig, ...l.widgetConfig, ...p },
              })
            }
          />
        </>
      )}
      <details open={!l.widgetKind}>
        <summary>Appearance & layout</summary>
        <div className="sg-pair">
          {color("color", "Fill")}
          {color("fill", "Base")}
          {color("borderColor", "Line")}
          {num("stroke", "Stroke", l.stroke ?? 0)}
          {num("radius", "Radius", l.radius ?? 0)}
          {num("pad", "Inset", l.pad ?? 0)}
          {check("shadow", "Shadow")}
          {check("clip", "Clip")}
          {num("blur", "Blur", l.blur ?? 0)}
          {num("reveal", "Reveal", l.reveal ?? 100, 0, 100)}
        </div>
        <Choice
          label="Blend"
          items={["normal", "screen", "multiply", "overlay"]}
          value={l.blend ?? "normal"}
          set={(blend) => change({ blend: blend as Layer["blend"] })}
        />
      </details>
      <details open>
        <summary>Motion</summary>
        {l.widgetKind && (
          <Choice
            label="Trigger"
            items={["Timeline", "Event"]}
            value={l.trigger ?? "Timeline"}
            set={(v) => change({ trigger: v as Layer["trigger"] })}
          />
        )}
        {check("visible", "Visible at key")}
        <Choice
          label="Preset"
          items={effects}
          value={l.effect ?? "Cut"}
          set={(effect) => change({ effect })}
        />
        <Choice
          label="Easing"
          items={["Smooth", "Linear", "Ease out", "Hold"]}
          value={l.ease ?? "Smooth"}
          set={(ease) => change({ ease })}
        />
        {num("duration", "Duration ms", l.duration ?? 600, 1, 60000)}
        {num("delay", "Delay ms", l.delay ?? 0, 0, 60000)}
        {check("loop", "Repeat")}
      </details>
    </>
  )
}
