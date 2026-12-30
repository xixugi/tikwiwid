import { readSettings, SettingsAccessError } from "./studioSettings"

export async function loadStudioSettings(signal: AbortSignal) {
  for (const delay of [0, 300, 900]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay))
    signal.throwIfAborted()
    try {
      return await readSettings(undefined, AbortSignal.any([signal, AbortSignal.timeout(4000)]))
    } catch (error) {
      if (signal.aborted || error instanceof SettingsAccessError || delay === 900) throw error
    }
  }
  throw new Error("Settings unavailable")
}

export function parseStudio<T extends { id: string; name: string; sources: unknown[] }>(raw: unknown) {
  const state = typeof raw === "string" ? JSON.parse(raw) : raw
  if (state != null && !Array.isArray(state.scenes)) throw new Error("Invalid workspace")
  const scenes: T[] = state?.scenes ?? []
  if (scenes.some((scene) => !scene || typeof scene.id !== "string" || !Array.isArray(scene.sources))) {
    throw new Error("Invalid scenes")
  }
  const selectedScene =
    (
      scenes.find((scene) => scene.id === state?.selectedScene || scene.name === state?.selectedScene) ??
      scenes[0]
    )?.id ?? ""
  return { scenes, selectedScene }
}
