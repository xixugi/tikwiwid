import { beforeAll, afterAll, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { once } from "node:events"
import { WebSocket } from "ws"
import type { Rule } from "@tikwiwid/shared"
import { startObsFixture } from "./fixtures/obs-server"

const dir = mkdtempSync(join(tmpdir(), "rule-engine-"))
const key = "local-rule-test-token"
const headers = { authorization: "Bearer " + key }
let app: typeof import("../index").app
let url: string
const rule: Rule = {
  id: "test",
  name: "Donasi",
  enabled: true,
  trigger: { type: "donation", minAmount: 10000 },
  actions: [
    { type: "switchScene", sceneName: "Istirahat" },
    { type: "alert", text: "Halo {name}", durationMs: 500 },
  ],
  priority: 10,
  cooldownMs: 0,
  userCooldownMs: 0,
  mode: "queue",
}
const sample = {
  type: "donation",
  timestamp: 1,
  id: crypto.randomUUID(),
  source: "simulator",
  donorName: "Ayu",
  amount: 25000,
  currency: "IDR",
}
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", join(dir, "rules.db"))
  vi.stubEnv("API_KEY", key)
  vi.stubEnv("GENERIC_WEBHOOK_TOKEN", key)
  vi.stubEnv("OVERLAY_TOKEN", key)
  vi.stubEnv("LOG_LEVEL", "fatal")
  app = (await import("../index")).app
  url = await app.listen({ host: "127.0.0.1", port: 0 })
})
afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const put = (rules: unknown[], auth = true) =>
  app.inject({
    method: "PUT",
    url: "/api/rules",
    headers: auth ? headers : {},
    payload: rules,
  })
it("validates before replacing and persists in the rules table", async () => {
  expect((await put([rule], false)).statusCode).toBe(401)
  expect((await put([rule])).statusCode).toBe(200)
  expect((await put([rule, rule])).statusCode).toBe(400)
  expect((await put([{ ...rule, actions: [] }])).statusCode).toBe(400)
  expect((await put([], false)).statusCode).toBe(401)
  const { closeDatabase, initializeDatabase, db } =
    await import("../db/migrate")
  const schema = await import("../db/schema")
  expect(db.select().from(schema.rules).all()[0].payload).toEqual(rule)
  closeDatabase()
  await initializeDatabase()
  expect((await app.inject({ url: "/api/rules" })).json().rules).toEqual([rule])
})
it("isolates previews, ignores manual events and runs real donations only once", async () => {
  const fixture = await startObsFixture()
  const ws = new WebSocket(
    url.replace("http:", "ws:") + "/ws?channel=overlay&widget=alert&token=" + key,
  )
  const packets: { type: string; action?: unknown }[] = []
  ws.on("message", (data) => packets.push(JSON.parse(data.toString())))
  await once(ws, "open")
  try {
    await app.inject({
      method: "PUT",
      url: "/api/connections/obs",
      payload: { host: "127.0.0.1", port: fixture.port },
    })
    expect(
      (await app.inject({ method: "POST", url: "/api/connectors/obs/connect" }))
        .statusCode,
    ).toBe(200)
    await put([rule])
    const preview = await app.inject({
      method: "POST",
      url: "/api/rules/test",
      payload: { rule, event: sample },
    })
    expect(preview.json()).toMatchObject({
      matched: true,
      dryRun: true,
      actions: [{ type: "switchScene" }, { type: "alert", text: "Halo Ayu" }],
    })
    expect(
      (await app.inject({ url: "/api/events" })).json().events,
    ).toHaveLength(0)
    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/events/publish",
          payload: { ...sample, source: "saweria" },
        })
      ).statusCode,
    ).toBe(400)
    const simulated = await app.inject({
      method: "POST",
      url: "/api/events/publish",
      payload: sample,
    })
    expect(simulated.statusCode).toBe(201)
    expect(simulated.json().rulePreviews).toEqual([
      { name: rule.name, actions: preview.json().actions },
    ])
    await expect.poll(() => packets.map(p=>p.type)).toEqual(["widget_config"])
    expect(fixture.state.scene).toBe("Studio")
    const send = () =>
      app.inject({
        method: "POST",
        url: "/webhooks/donations/generic",
        headers: { "x-webhook-token": key },
        payload: {
          transaction_id: "test-1",
          amount: 25000,
          currency: "IDR",
          donor_name: "Ayu",
        },
      })
    expect((await send()).statusCode).toBe(200)
    expect((await send()).json().duplicate).toBe(true)
    await expect
      .poll(() => packets.filter((p) => p.type === "rule_action"))
      .toEqual([
        {
          type: "rule_action",
          action: { type: "alert", text: "Halo Ayu", durationMs: 500 },
        },
      ])
    expect(
      fixture.calls.filter((c) => c.requestType === "SetCurrentProgramScene"),
    ).toHaveLength(1)
  } finally {
    await put([])
    ws.terminate()
    await app.inject({ method: "POST", url: "/api/connectors/obs/disconnect" })
    fixture.close()
  }
})
