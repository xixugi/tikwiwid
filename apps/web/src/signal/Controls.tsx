import { eventSourceSchema, type WidgetConfig, type WidgetKind } from "@tikwiwid/shared"
import { collections, accents } from "./model"
import { defaults, variants } from "./Graphic"
export function Field({
  label,
  value,
  set,
  min = -10000,
  max = 10000,
  step = 1,
}: {
  label: string
  value: number
  set: (n: number) => void
  min?: number
  max?: number
  step?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Math.round(value * 100) / 100}
        onChange={(e) => set(Math.max(min, Math.min(max, Number(e.target.value))))}
      />
    </label>
  )
}
export function Choice({
  label,
  value,
  items,
  set,
}: {
  label: string
  value: string
  items: readonly string[]
  set: (v: string) => void
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {items.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
export function Controls({
  kind,
  config: c,
  patch,
}: {
  kind: WidgetKind
  config: WidgetConfig
  patch: (v: Partial<WidgetConfig>) => void
}) {
  const providers = c.providers ?? []
  const color = (name: string, key: "accent" | "textColor" | "background", fallback: string) => (
    <label>
      {name}
      <input type="color" value={c[key] ?? fallback} onChange={(e) => patch({ [key]: e.target.value })} />
    </label>
  )
  const url = (name: string, key: "artwork" | "sound" | "mediaUrl") => (
    <label>
      {name}
      <input
        type="url"
        placeholder="https://…"
        value={c[key] ?? ""}
        onChange={(e) => patch({ [key]: e.target.value || undefined })}
      />
    </label>
  )
  return (
    <>
      <details open>
        <summary>Appearance</summary>
        <Choice
          label="Collection"
          value={c.collection ?? collections[defaults[kind]]}
          items={collections}
          set={(v) => {
            const n = collections.findIndex((i) => i === v)
            patch({ collection: collections[n], accent: accents[n] })
          }}
        />
        <Choice
          label="Layout"
          value={c.variant ?? variants(kind)[0]}
          items={variants(kind)}
          set={(variant) => patch({ variant })}
        />
        <div className="sg-pair">
          {color("Accent", "accent", "#d6fa52")}
          {color("Type", "textColor", "#ffffff")}
          {color("Base", "background", "#111214")}
          <Field
            label="Size"
            value={c.fontSize}
            min={12}
            max={64}
            set={(fontSize) => patch({ fontSize })}
          />
          <Field
            label="Radius"
            value={c.radius ?? 0}
            min={0}
            max={32}
            set={(radius) => patch({ radius })}
          />
          <Field
            label="Inset"
            value={c.padding ?? 12}
            min={0}
            max={48}
            set={(padding) => patch({ padding })}
          />
        </div>
        <button
          onClick={() =>
            patch({ background: undefined, textColor: undefined, radius: undefined, padding: undefined })
          }
        >
          Use collection styling
        </button>
      </details>
      <details open>
        <summary>Content & binding</summary>
        {kind === "custom" &&
          (["customHtml", "customCss", "customJs"] as const).map((k) => (
            <label key={k}>
              {k.slice(6)}
              <textarea value={c[k] ?? ""} onChange={(e) => patch({ [k]: e.target.value })} />
            </label>
          ))}
        {["alert", "tip-jar", "sponsor-banner", "recent-supporter", "media-share", "polling"].includes(
          kind,
        ) && (
          <>
            <label>
              Title
              <input
                placeholder="{name}"
                value={c.messageTemplate ?? ""}
                onChange={(e) => patch({ messageTemplate: e.target.value })}
              />
            </label>
            <small>{"{name}   {amount}   {event}"}</small>
            {url("Artwork / GIF", "artwork")}
          </>
        )}
        {kind.endsWith("goal") && (
          <Field
            label="Target"
            min={1}
            max={1e12}
            value={c.target ?? (kind === "donation-goal" ? 1000000 : 100)}
            set={(target) => patch({ target })}
          />
        )}
        {kind === "chat" && (
          <>
            <Field
              label="Messages"
              min={1}
              max={30}
              value={c.maxMessages}
              set={(maxMessages) => patch({ maxMessages })}
            />
            <Field
              label="Lifetime ms"
              value={c.lifetime ?? 0}
              min={0}
              max={120000}
              set={(lifetime) => patch({ lifetime })}
            />
          </>
        )}
        {kind === "alert" && (
          <Choice
            label="Event"
            value={c.binding ?? "all"}
            items={["all", "gift", "donation", "follow", "subscribe"]}
            set={(v) => patch({ binding: v as WidgetConfig["binding"] })}
          />
        )}
        <label>
          Enabled
          <input
            type="checkbox"
            checked={c.enabled}
            onChange={(e) => patch({ enabled: e.target.checked })}
          />
        </label>
        <label>
          Hide without events
          <input
            type="checkbox"
            checked={!!c.onlyWithData}
            onChange={(e) => patch({ onlyWithData: e.target.checked })}
          />
        </label>
        <small>{providers.length ? "Selected providers" : "All available providers"}</small>
        <div className="sg-wrap">
          {eventSourceSchema.options
            .filter((p) => p !== "simulator")
            .map((p) => (
              <button
                key={p}
                aria-pressed={providers.includes(p)}
                onClick={() =>
                  patch({
                    providers: providers.includes(p) ? providers.filter((x) => x !== p) : [...providers, p],
                  })
                }
              >
                {p}
              </button>
            ))}
        </div>
      </details>
      <details>
        <summary>Motion & sound</summary>
        <Choice
          label="Entrance"
          value={c.entrance ?? "Collection"}
          items={["Collection", "fade", "slide", "pop"]}
          set={(v) => patch({ entrance: v === "Collection" ? undefined : (v as WidgetConfig["entrance"]) })}
        />
        <Choice
          label="Exit"
          value={c.exit ?? "fade"}
          items={["fade", "slide"]}
          set={(v) => patch({ exit: v as WidgetConfig["exit"] })}
        />
        <Field label="Delay ms" min={0} value={c.delay ?? 0} set={(delay) => patch({ delay })} />
        <Field label="Enter ms" min={0} value={c.enterMs ?? 450} set={(enterMs) => patch({ enterMs })} />
        <Field
          label="Total ms"
          min={1000}
          max={60000}
          value={c.durationMs}
          set={(durationMs) => patch({ durationMs })}
        />
        <Field label="Exit ms" min={0} value={c.exitMs ?? 350} set={(exitMs) => patch({ exitMs })} />
        {url("Sound URL", "sound")}
        {url("Media URL", "mediaUrl")}
        <Choice
          label="Media"
          value={c.mediaType ?? "video"}
          items={["audio", "video"]}
          set={(v) => patch({ mediaType: v as "audio" | "video" })}
        />
        <label>
          Speak supporter
          <input type="checkbox" checked={!!c.speak} onChange={(e) => patch({ speak: e.target.checked })} />
        </label>
      </details>
    </>
  )
}
