export class SettingsAccessError extends Error {}

let dashboardKey = ""
export function setDashboardKey(key: string) {
  tail = undefined
  dashboardKey = key.trim()
}
export function dashboardHeaders(): Record<string, string> {
  return dashboardKey ? { Authorization: "Bearer " + dashboardKey } : {}
}
let pending = Promise.resolve()

export async function readSettings(headers?: HeadersInit, signal?: AbortSignal) {
  tail = undefined
  await pending
  return fetchSettings(headers, signal)
}

async function fetchSettings(headers?: HeadersInit, signal?: AbortSignal) {
  const auth = new Headers(headers)
  if (dashboardKey && !auth.has("Authorization")) auth.set("Authorization", "Bearer " + dashboardKey)
  signal?.throwIfAborted()
  const response = await fetch("/api/settings", { headers: auth, cache: "no-store", signal })
  if (response.status === 401 || response.status === 403) throw new SettingsAccessError()
  if (!response.ok) throw new Error("Settings unavailable")
  const { settings } = await response.json()
  if (!settings || typeof settings !== "object" || Array.isArray(settings))
    throw new Error("Invalid settings")
  return settings
}

export function updateSettings(
  change: (settings: Record<string, string>) => Record<string, string>,
  headers?: Record<string, string>,
) {
  tail = undefined
  const task = pending.then(async () => {
    const settings = await fetchSettings(headers, AbortSignal.timeout(6000))
    const saved = await fetch("/api/settings", {
      method: "PATCH",
      signal: AbortSignal.timeout(6000),
      headers: { "Content-Type": "application/json", ...dashboardHeaders(), ...headers },
      body: JSON.stringify(change(settings)),
    })
    if (!saved.ok) throw new Error("Could not save Studio")
  })
  pending = task.catch(() => {})
  return task
}

// Collapse consecutive edits while an earlier request is in flight. Reads and
// read-modify-write operations form barriers and must never be skipped.
let tail: { key: string; value: string; task: Promise<void> } | undefined
export function saveSetting(key: string, value: string) {
  if (tail?.key === key) {
    tail.value = value
    return tail.task
  }
  const entry = { key, value, task: pending }
  const headers = dashboardHeaders()
  const task = pending.then(async () => {
    if (tail === entry) tail = undefined
    const result = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ [key]: entry.value }),
      signal: AbortSignal.timeout(6000),
    })
    if (!result.ok) throw Error("Could not save " + key)
  })
  entry.task = task
  tail = entry
  pending = task.catch(() => {})
  return task
}
