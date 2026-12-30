import { dashboardHeaders, readSettings, updateSettings } from "../studioSettings"
import { parseStudio } from "../studioRecovery"
import { newScene, type Layer, type Workspace } from "./model"
import type { WidgetConfig, WidgetKind } from "@tikwiwid/shared"

export type Instance = { id: string; name: string; kind: WidgetKind; config: WidgetConfig }
export const headers = (key = "") => ({
  "Content-Type": "application/json",
  "X-Tikwiwid": "dashboard",
  ...(key ? { Authorization: "Bearer " + key } : dashboardHeaders()),
})
export async function request(url: string, body: unknown, key = "", method = "POST") {
  const response = await fetch(url, { method, headers: headers(key), body: JSON.stringify(body) })
  if (!response.ok)
    throw new Error(response.status === 401 ? "Dashboard access required" : "Could not save changes")
  return response.json()
}
export async function workspace() {
  const data = await readSettings()
  const w: Workspace = parseStudio<LayerScene>(data.studio_local_state)
  if (!w.scenes.length) {
    const s = newScene("Scene 1")
    w.scenes = [s]
    w.selectedScene = s.id
  }
  return w
}
type LayerScene = Workspace["scenes"][number]
export function insert(l: Layer, key = "") {
  return updateSettings((settings) => {
    const w = parseStudio<LayerScene>(settings.studio_local_state)
    if (!w.scenes.length) {
      const s = newScene("Scene 1")
      w.scenes.push(s)
      w.selectedScene = s.id
    }
    w.scenes.find((s) => s.id === w.selectedScene)!.sources.push(l)
    return { studio_local_state: JSON.stringify(w) }
  }, headers(key))
}
export function saveWorkspace(w: Workspace) {
  return updateSettings(() => ({ studio_local_state: JSON.stringify(w) }))
}
export const origin = import.meta.env.VITE_OVERLAY_ORIGIN || "http://127.0.0.1:5174"
export async function publish(scene: LayerScene, key = "") {
  const { id, token } = await request("/api/signal/publish", scene, key)
  const url = new URL("/overlay/", origin)
  url.searchParams.set("composition", id)
  url.hash = new URLSearchParams({ token }).toString()
  return url.href
}
