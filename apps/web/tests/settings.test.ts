import { test, expect } from "bun:test"
import { saveSetting, readSettings, updateSettings } from "../src/studioSettings"
test("coalesces pending edits, preserves read order and recovers after a rejected write", async () => {
  const original = globalThis.fetch
  const settings: Record<string, string> = {}
  let writes = 0
  globalThis.fetch = (async (_url: RequestInfo | URL, opts?: RequestInit) => {
    if (opts?.method === "PATCH") {
      writes++
      const patch = JSON.parse(String(opts.body))
      if (patch.bad) return new Response(null, { status: 400 })
      Object.assign(settings, patch)
    }
    return Response.json({ settings })
  }) as typeof fetch
  try {
    const first = saveSetting("a", "1")
    const second = saveSetting("a", "2")
    expect(first).toBe(second)
    await second
    expect(writes).toBe(1)
    expect((await readSettings()).a).toBe("2")
    await expect(saveSetting("bad", "1")).rejects.toThrow()
    await updateSettings((data) => ({ b: data.a + "3" }))
    expect(await readSettings()).toEqual({ a: "2", b: "23" })
  } finally {
    globalThis.fetch = original
  }
})
