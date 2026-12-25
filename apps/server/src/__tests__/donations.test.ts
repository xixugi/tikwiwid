import { beforeAll, afterAll, expect, it, vi } from "vitest"
import { createHmac } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { once } from "node:events"
import { WebSocket } from "ws"
import type { AppEvent } from "@tikwiwid/shared"

const dir = mkdtempSync(join(tmpdir(), "donation-"))
const secret = "local-test-token-phase03"
const token = { "x-webhook-token": secret }
const now = "2026-12-23T17:35:11+07:00"
const generic = {
  transaction_id: "generic-001",
  donor_name: "Ayu",
  amount: 25000,
  currency: "IDR",
  message: "Hai",
}
let app: typeof import("../index").app
let url: string
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", join(dir, "db.sqlite"))
  vi.stubEnv("LOG_LEVEL", "fatal")
  vi.stubEnv("GENERIC_WEBHOOK_TOKEN", undefined)
  app = (await import("../index")).app
  url = await app.listen({ host: "127.0.0.1", port: 0 })
  for (const id of ["saweria", "trakteer", "sociabuzz"]) await save(id, secret)
})
afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const save = (id: string, value: string | null) =>
  app.inject({
    method: "PUT",
    url: "/api/connections/" + id,
    payload: { secret: value },
  })
const post = (
  id: string,
  body: object | string,
  headers: Record<string, string> = {},
) =>
  app.inject({
    method: "POST",
    url: "/webhooks/donations/" + id,
    headers: { "content-type": "application/json", ...headers },
    payload: typeof body === "string" ? body : JSON.stringify(body),
  })
const events = async () =>
  (await app.inject({ url: "/api/events" })).json().events as AppEvent[]
const sign = (body: string) =>
  createHmac("sha256", secret).update(body).digest("hex")

it("verifies signed Saweria fields and drops donor email", async () => {
  const data = {
    version: "2022.01",
    id: "id-1",
    amount_raw: 10000,
    donator_name: "Yuni",
    donator_email: "private@example.org",
    created_at: now,
    cut: 500,
    donator_is_user: false,
    message: "Hai",
  }
  const header = {
    "saweria-callback-signature": sign(
      "2022.01id-110000Yuniprivate@example.org",
    ),
  }
  expect(
    (await post("saweria", { ...data, amount_raw: 50000 }, header)).statusCode,
  ).toBe(401)
  const reply = await post("saweria", data, header)
  expect(reply.statusCode).toBe(200)
  const event = (await events()).find((e) => e.id === reply.json().eventId)
  expect(event).toMatchObject({
    source: "saweria",
    donorName: "Yuni",
    amount: 10000,
  })
  expect(JSON.stringify(event)).not.toContain(data.donator_email)
})
it("accepts separate Trakteer tips by one supporter, not supporter IDs as transactions", async () => {
  const tip = {
    transaction_id: "id-1",
    type: "tip",
    supporter_name: "Budi",
    supporter_id: "same",
    price: 20000,
    quantity: 2,
    net_amount: 19000,
    created_at: now,
    supporter_message: "oke",
  }
  expect(
    (await post("trakteer", tip, { "x-webhook-token": "wrong" })).statusCode,
  ).toBe(401)
  expect(
    (await post("trakteer", { ...tip, transaction_id: undefined }, token))
      .statusCode,
  ).toBe(400)
  for (const id of ["id-1", "id-2"])
    expect(
      (await post("trakteer", { ...tip, transaction_id: id }, token))
        .statusCode,
    ).toBe(200)
  const tips = (await events()).filter((e) => e.source === "trakteer")
  expect(tips).toHaveLength(2)
  expect(tips[0]).toMatchObject({ amount: 20000, message: "oke" })
})
it("verifies exact bytes of the experimental SociaBuzz relay", async () => {
  const body = JSON.stringify(
    {
      transaction_id: "relay",
      supporter_name: "Nia",
      amount: 5000,
      timestamp: 1730000000,
    },
    null,
    2,
  )
  const headers = { "x-sociabuzz-signature": sign(body) }
  expect((await post("sociabuzz", body + " ", headers)).statusCode).toBe(401)
  expect((await post("sociabuzz", body, headers)).statusCode).toBe(200)
})
it("rejects disabled, malformed and unauthenticated generic donations", async () => {
  await save("generic", null)
  expect((await post("generic", generic, token)).statusCode).toBe(503)
  expect((await save("generic", "short")).statusCode).toBe(400)
  const config = await save("generic", secret)
  expect(config.json()).toMatchObject({ state: "configured", hasSecret: true })
  expect(config.body).not.toContain(secret)
  const before = await events()
  for (const headers of [{}, { "x-webhook-token": "wrong" }])
    expect(
      (await post("generic", generic, headers as Record<string, string>))
        .statusCode,
    ).toBe(401)
  for (const invalid of [
    { amount: -1 },
    { amount: 0 },
    { currency: "USD" },
    { transaction_id: " " },
    { donor_name: " " },
    { source: "saweria" },
    { amount: "100" },
  ])
    expect(
      (await post("generic", { ...generic, ...invalid }, token)).statusCode,
    ).toBe(400)
  expect((await post("generic", "{", token)).statusCode).toBe(400)
  expect((await events()).length).toBe(before.length)
})
it("returns the persisted ID for concurrent and post-restart retries with one WS notification", async () => {
  await save("generic", secret)
  const socket = new WebSocket(
    url.replace("http:", "ws:") + "/ws?channel=dashboard",
  )
  const seen: string[] = []
  socket.on("message", (bytes) =>
    seen.push(JSON.parse(bytes.toString()).event.id),
  )
  await once(socket, "open")
  try {
    const replies = await Promise.all(
      Array.from({ length: 6 }, () => post("generic", generic, token)),
    )
    expect(replies.every((r) => r.statusCode === 200)).toBe(true)
    const id = replies[0].json().eventId
    expect(new Set(replies.map((r) => r.json().eventId))).toEqual(new Set([id]))
    expect(replies.filter((r) => r.json().duplicate === false)).toHaveLength(1)
    const { initializeDatabase, closeDatabase } = await import("../db/migrate")
    closeDatabase()
    await initializeDatabase()
    expect((await post("generic", generic, token)).json()).toMatchObject({
      eventId: id,
      duplicate: true,
    })
    const rows = (await events()).filter((e) => e.source === "webhook")
    expect(rows).toHaveLength(1)
    const status = await app.inject({ url: "/api/connections" })
    expect(status.body).not.toContain(secret)
    expect(status.json().connections).toContainEqual(
      expect.objectContaining({
        id: "generic",
        lastDonationAt: expect.any(Number),
      }),
    )
    expect(rows[0]).toMatchObject({ id, type: "donation", amount: 25000 })
    await expect.poll(() => seen).toEqual([id])
  } finally {
    socket.terminate()
  }
})
