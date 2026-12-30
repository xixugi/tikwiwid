import {dashboardHeaders} from "./studioSettings"
import type { Layer, Scene } from "./signal/model"
import { parseStudio } from "./studioRecovery"
import {
  widgetKinds,
  widgetConfigSchema,
  widgetKindSchema,
  type WidgetConfig,
  type WidgetKind,
} from "@tikwiwid/shared"
import { meta } from "./widgetCatalog"

export type Entry = {
  original?: Layer
  id: string
  name: string
  category: string
  description: string
  kind:
    "widget" | "text" | "shape" | "image" | "video" | "overlay" | "browser" | "audio" | "camera" | "screen"
  widgetKind?: WidgetKind
  widgetConfig?: WidgetConfig
  instanceId?: string
  mediaUrl?: string
  overlayId?: string
  text?: string
  opacity?: number
}

export const widgets: Entry[] = widgetKinds.map((widgetKind) => ({
  ...meta[widgetKind],
  id: "widget-" + widgetKind,
  kind: "widget",
  widgetKind,
}))

export function safeUrl(value: unknown) {
  if (typeof value !== "string") return undefined
  try {
    const url = new URL(value)
    return ["https:", "http:"].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item) => item && typeof item.name === "string" && typeof item.id === "string")
    : []
}

export function libraryEntries(data: Record<string, unknown>): Entry[] {
  const configs = data.widgets as Partial<Record<WidgetKind, unknown>> | undefined
  const entries = widgets.map((item): Entry => ({
    ...item,
    widgetConfig: widgetConfigSchema.safeParse(configs?.[item.widgetKind!]).data,
  }))
  for (const raw of records(data.instances)) {
    const widgetKind = widgetKindSchema.safeParse(raw.kind).data
    const widgetConfig = widgetConfigSchema.safeParse(raw.config).data
    if (widgetKind && widgetConfig && raw.id !== widgetKind)
      entries.push({
        id: "instance-" + raw.id,
        name: String(raw.name),
        category: "My Widgets",
        description: meta[widgetKind].name,
        kind: "widget",
        widgetKind,
        widgetConfig,
        instanceId: String(raw.id),
      })
  }
  for (const raw of records(data.media)) {
    const mediaUrl = safeUrl(raw.url)
    if (mediaUrl && (raw.kind === "image" || raw.kind === "video"))
      entries.push({
        id: "media-" + raw.id,
        name: String(raw.name),
        category: "Media Library",
        description: raw.kind,
        kind: raw.kind,
        mediaUrl,
      })
  }
  for (const raw of records(data["saved-overlays"]))
    entries.push({
      id: "overlay-" + raw.id,
      name: String(raw.name),
      category: "Overlays",
      description: "Saved overlay",
      kind: "overlay",
      overlayId: String(raw.id),
    })
  for (const raw of records(data.sounds)) {
    const mediaUrl = safeUrl(raw.source)
    if (mediaUrl)
      entries.push({
        id: "sound-" + raw.id,
        name: String(raw.name),
        category: "Soundboard",
        description: "Audio",
        kind: "audio",
        mediaUrl,
      })
  }
  const settings = data.settings as Record<string, unknown> | undefined
  try {
    const workspace = parseStudio<Scene>(settings?.studio_local_state)
    for (const scene of workspace.scenes)
      for (const layer of scene.sources) {
        entries.push({
          id: "scene-" + scene.id + "-" + layer.id,
          name: layer.name,
          category: "Scene sources",
          description: scene.name + " / " + layer.type,
          kind: layer.type,
          original: layer,
          widgetKind: layer.widgetKind,
          widgetConfig: layer.widgetConfig,
          instanceId: layer.instanceId,
          mediaUrl: layer.mediaUrl,
        })
      }
  } catch {
    /* The other catalogs remain usable during recovery. */
  }
  let sources: unknown
  try {
    sources = JSON.parse(String(settings?.sources ?? "{}")).sources
  } catch {
    /* Ignore malformed legacy settings. */
  }
  for (const raw of records(sources)) {
    const kind = raw.type
    if (kind === "widget") {
      const widgetKind = widgetKindSchema.safeParse(raw.widgetKind).data ?? "alert"
      entries.push({
        id: "source-" + raw.id,
        name: String(raw.name),
        category: "Sources",
        description: meta[widgetKind].name,
        kind,
        widgetKind,
        widgetConfig: widgetConfigSchema.safeParse(configs?.[widgetKind]).data,
      })
      continue
    }
    if (
      kind !== "camera" &&
      kind !== "screen" &&
      kind !== "text" &&
      kind !== "image" &&
      kind !== "video" &&
      kind !== "browser" &&
      kind !== "audio"
    )
      continue
    entries.push({
      id: "source-" + raw.id,
      name: String(raw.name),
      category: "Sources",
      description: kind,
      kind,
      text: String(raw.text || raw.name),
      mediaUrl: safeUrl(raw.mediaUrl ?? raw.url),
      opacity: typeof raw.opacity === "number" ? raw.opacity : 100,
    })
  }
  return entries
}

export async function loadLibrary(signal: AbortSignal) {
  const results = await Promise.allSettled(
    ["widgets", "widget-instances", "media", "saved-overlays", "sounds", "settings"].map(async (path) => {
      const response = await fetch("/api/" + path, { signal, cache: "no-store",headers:dashboardHeaders() })
      if (!response.ok) throw new Error(path)
      return response.json()
    }),
  )
  const data = Object.assign(
    {},
    ...results.map((result) => (result.status === "fulfilled" ? result.value : {})),
  )
  return {
    entries: libraryEntries(data),
    incomplete: results.some((result) => result.status === "rejected"),
  }
}
