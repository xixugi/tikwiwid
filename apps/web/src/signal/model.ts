import type { WidgetConfig, WidgetKind } from "@tikwiwid/shared"
import type { Entry } from "../sourceLibrary"

export const collections = [
  "Signal",
  "Monograph",
  "Afterhours",
  "Arcade",
  "Softform",
  "Velocity",
  "Noir",
  "Frequency",
] as const
export type Collection = (typeof collections)[number]
export const accents = [
  "#d6fa52",
  "#f1e8d6",
  "#f6a5ff",
  "#ffd251",
  "#ffb89e",
  "#ff6542",
  "#ffffff",
  "#77dfce",
]
export const effects = [
  "Cut",
  "Fade",
  "Slide",
  "Elastic",
  "Spring",
  "Stagger",
  "Glitch",
  "Pixel reveal",
  "Typographic reveal",
  "Cinematic reveal",
]
export type Frame = {
  t: number
  x: number
  y: number
  rotation: number
  opacity: number
  scale: number
  color: string
  blur: number
  reveal: number
  visible: boolean
}
export type Layer = Partial<Frame> & {
  id: string
  type: Entry["kind"]
  name: string
  visible: boolean
  x: number
  y: number
  width: number
  height: number
  locked?: boolean
  widgetKind?: WidgetKind
  widgetConfig?: WidgetConfig
  instanceId?: string
  mediaUrl?: string
  overlayId?: string
  text?: string
  fontSize?: number
  fontFamily?: string
  weight?: number
  leading?: number
  tracking?: number
  align?: "left" | "center" | "right"
  caps?: boolean
  outline?: number
  radius?: number
  stroke?: number
  borderColor?: string
  fill?: string
  blend?: "normal" | "screen" | "multiply" | "overlay"
  shadow?: boolean
  pad?: number
  clip?: boolean
  anchor?: string
  ratio?: boolean
  groups?: string[]
  frames?: Frame[]
  trigger?: "Timeline" | "Event"
  effect?: string
  ease?: string
  delay?: number
  duration?: number
  loop?: boolean
}
export type Scene = {
  id: string
  name: string
  sources: Layer[]
  width?: number
  height?: number
  length?: number
  loopStart?: number
  loopEnd?: number
}
export type Workspace = { scenes: Scene[]; selectedScene: string }
export const newScene = (name: string): Scene => ({
  id: crypto.randomUUID(),
  name,
  sources: [],
  width: 1920,
  height: 1080,
})
export function makeLayer(e: Entry, x = 50, y = 50): Layer {
  const w = e.kind === "text" ? 40 : 36,
    h = e.kind === "text" ? 12 : 30
  return {
    id: crypto.randomUUID(),
    type: e.kind,
    name: e.name,
    x: x - w / 2,
    y: y - h / 2,
    width: w,
    height: h,
    visible: true,
    text: e.text ?? (e.kind === "text" ? "ON AIR" : undefined),
    color: e.kind === "shape" ? "#d6fa52" : "#f2f1eb",
    fontSize: 54,
    opacity: e.opacity ?? 100,
    widgetKind: e.widgetKind,
    widgetConfig: e.widgetConfig,
    instanceId: e.instanceId,
    mediaUrl: e.mediaUrl,
    overlayId: e.overlayId,
  }
}
export function frame(l: Layer, t: number): Frame {
  return {
    t,
    x: l.x,
    y: l.y,
    opacity: l.opacity ?? 100,
    scale: l.scale ?? 100,
    rotation: l.rotation ?? 0,
    blur: l.blur ?? 0,
    reveal: l.reveal ?? 100,
    visible: l.visible,
    color: l.color ?? "#f2f1eb",
  }
}
export function pose(l: Layer, t: number, index = 0) {
  const keys = l.frames ?? []
  let out = frame(l, t)
  if (keys.length) {
    const a = keys.findLast((k) => k.t <= t) ?? keys[0],
      b = keys.find((k) => k.t >= t) ?? keys[keys.length - 1]
    const f = (t - a.t) / (b.t - a.t || 1)
    const p =
      l.ease === "Linear"
        ? f
        : l.ease === "Hold"
          ? 0
          : l.ease === "Ease out"
            ? 1 - (1 - f) ** 3
            : f * f * (3 - 2 * f)
    out = { ...a }
    for (const key of ["x", "y", "rotation", "scale", "opacity", "blur", "reveal"] as const)
      out[key] = a[key] + (b[key] - a[key]) * p
    out.color =
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.round(
            parseInt(a.color.slice(i, i + 2), 16) * (1 - p) + parseInt(b.color.slice(i, i + 2), 16) * p,
          )
            .toString(16)
            .padStart(2, "0"),
        )
        .join("")
  }
  const duration = l.duration ?? 600
  const elapsed = t - (l.delay ?? 0) - (l.effect === "Stagger" ? index * 100 : 0)
  const u = Math.min(1, Math.max(0, l.loop ? elapsed % duration : elapsed) / duration)
  if (elapsed < 0) out.opacity = 0
  switch (l.effect) {
    case "Fade":
    case "Stagger":
      out.opacity *= u
      break
    case "Slide":
      out.x -= 30 * (1 - u) ** 3
      out.opacity *= u
      break
    case "Elastic":
    case "Spring":
      out.scale *= 1 - Math.exp(-6 * u) * Math.cos(u * (l.effect === "Spring" ? 10 : 19))
      break
    case "Glitch":
      out.x += Math.sin(Math.floor(u * 18) * 9) * (1 - u) * 4
      break
    case "Pixel reveal":
      out.reveal *= Math.floor(12 * u) / 12
      break
    case "Typographic reveal":
      out.reveal *= u
      break
    case "Cinematic reveal":
      out.blur += 20 * (1 - u)
      out.scale *= 1.25 - 0.25 * u
      out.opacity *= u
  }
  return out
}
