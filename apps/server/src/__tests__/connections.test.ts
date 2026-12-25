import { once } from "node:events"
import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { createHmac, randomUUID } from "node:crypto"
import Database from "better-sqlite3"

const dir = mkdtempSync(join(tmpdir(), "connections-"))
const path = join(dir, "test.db")
const secret = "private-test-123456"
let app: typeof import("../index").app
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", path)
  vi.stubEnv("DATA_DIR", dir)
  vi.stubEnv("LOG_LEVEL", "fatal")
  vi.stubEnv("ENCRYPTION_KEY", undefined)
  app = (await import("../index")).app
})
afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})
const put = (id: string, payload: Record<string, unknown>) =>
  app.inject({ method: "PUT", url: "/api/connections/" + id, payload })
it("rejects invalid settings and TikTok credentials", async () => {
  expect(
    (await put("tiktok", { username: "abc", password: secret })).statusCode,
  ).toBe(400)
  expect(
    (await put("obs", { host: "localhost", port: 70000 })).statusCode,
  ).toBe(400)
  expect((await put("obs", { host: "user@host", port: 4455 })).statusCode).toBe(
    400,
  )
  expect((await put("saweria", { secret: " " })).statusCode).toBe(400)
  expect((await put("tiktok", { username: "@creator" })).json()).toMatchObject({
    username: "creator",
    state: "disconnected",
  })
})
it("keeps secrets encrypted, write-only, and bound to the OBS endpoint", async () => {
  const obs = { host: "localhost", port: 4455 }
  const saved = await put("obs", { ...obs, secret })
  expect(saved.statusCode).toBe(200)
  expect(saved.body).not.toContain(secret)
  expect((await put("obs", obs)).json().hasSecret).toBe(true)
  const db = new Database(path, { readonly: true })
  try {
    const raw = db
      .prepare("SELECT payload FROM connections WHERE id='obs'")
      .pluck()
      .get() as string
    expect(raw).not.toContain(secret)
    expect(JSON.parse(raw).encrypted).toBeTruthy()
  } finally {
    db.close()
  }
  for (const url of [
    "/api/connections",
    "/api/connectors",
    "/api/connectors/obs/status",
    "/api/obs/status",
    "/health",
  ]) {
    const result = await app.inject({ url })
    expect(result.statusCode).toBe(200)
    expect(result.body).not.toContain(secret)
  }
  expect((await put("obs", { ...obs, port: 4456 })).json().hasSecret).toBe(
    false,
  )
})
it("uses saved webhook secrets immediately and allows explicit removal", async () => {
  const body = JSON.stringify({
    id: randomUUID(),
    donor_name: "Test",
    amount: 10000,
    currency: "IDR",
    message: "hello",
    created_at: new Date().toISOString(),
  })
  const send = () =>
    app.inject({
      method: "POST",
      url: "/webhooks/donations/saweria",
      payload: body,
      headers: {
        "content-type": "application/json",
        "x-saweria-signature": createHmac("sha256", secret)
          .update(body)
          .digest("hex"),
      },
    })
  expect((await put("saweria", { secret })).json().state).toBe("configured")
  expect((await send()).statusCode).toBe(200)
  expect((await put("saweria", { secret: null })).json().state).toBe(
    "unconfigured",
  )
  expect((await send()).statusCode).not.toBe(200)
})

it("reflects real adapter state across manual actions and a failed reconnect", async () => {
  const { ObsConnector } = await import("../connectors/adapters/obs")
  let state = "disconnected"
  const status = vi
    .spyOn(ObsConnector.prototype, "getStatus")
    .mockImplementation(
      () =>
        ({ connectionState: state }) as ReturnType<
          InstanceType<typeof ObsConnector>["getStatus"]
        >,
    )
  const connect = vi
    .spyOn(ObsConnector.prototype, "connect")
    .mockImplementation(async () => {
      state = "connected"
    })
  const disconnect = vi
    .spyOn(ObsConnector.prototype, "disconnect")
    .mockImplementation(async () => {
      state = "disconnected"
    })
  const act = (action: string) =>
    app.inject({ method: "POST", url: "/api/connectors/obs/" + action })
  try {
    expect((await act("connect")).json().status.connectionState).toBe(
      "connected",
    )
    expect((await act("connect")).statusCode).toBe(409)
    expect(connect).toHaveBeenCalledTimes(1)
    expect((await act("reconnect")).statusCode).toBe(200)
    expect(disconnect).toHaveBeenCalled()
    expect((await act("disconnect")).json().status.connectionState).toBe(
      "disconnected",
    )
    connect.mockImplementationOnce(async () => {
      state = "error"
    })
    expect((await act("connect")).statusCode).toBe(502)
    expect(
      (await app.inject({ url: "/api/connectors/obs/status" })).json().status
        .connectionState,
    ).not.toBe("connected")
  } finally {
    status.mockRestore()
    connect.mockRestore()
    disconnect.mockRestore()
  }
})

it("reloads secrets with the same key after reopening the database", async () => {
  const { ConnectionStore } = await import("../db/connections")
  const { getConfig } = await import("../lib/config")
  const { closeDatabase, initializeDatabase } = await import("../db/migrate")
  for (const id of ["trakteer", "sociabuzz"] as const) {
    expect((await put(id, { secret })).body).not.toContain(secret)
  }
  closeDatabase()
  await initializeDatabase()
  const saved = new ConnectionStore(getConfig())
  expect(saved.secret("trakteer")).toBe(secret)
  expect(saved.secret("sociabuzz")).toBe(secret)
  const wrong = new ConnectionStore({
    ...getConfig(),
    ENCRYPTION_KEY: "different-test-key",
  })
  expect(() => wrong.secret("trakteer")).toThrow()
})

it("handles OBS identification and remote close with a local WebSocket fixture", async () => {
  const { WebSocketServer } = await import("ws")
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 })
  await once(server, "listening")
  server.on("connection", (socket) => {
    socket.send(
      JSON.stringify({
        op: 0,
        d: { obsWebSocketVersion: "5.0.0", rpcVersion: 1 },
      }),
    )
    socket.on("message", (bytes) => {
      const { op, d } = JSON.parse(bytes.toString())
      if (op === 1)
        socket.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } }))
      if (op === 6)
        socket.send(
          JSON.stringify({
            op: 7,
            d: {
              requestId: d.requestId,
              requestType: d.requestType,
              requestStatus: { result: true, code: 100 },
              responseData: {
                obsVersion: "30",
                currentProgramSceneName: "Scene",
              },
            },
          }),
        )
    })
  })
  try {
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("No port")
    expect(
      (await put("obs", { host: "127.0.0.1", port: address.port })).statusCode,
    ).toBe(200)
    const response = await app.inject({
      method: "POST",
      url: "/api/connectors/obs/connect",
    })
    expect(response.json()).toMatchObject({
      status: { connectionState: "connected" },
    })
    expect(
      (await put("obs", { host: "localhost", port: 4455 })).statusCode,
    ).toBe(409)
    for (const socket of server.clients) socket.close()
    await expect
      .poll(
        async () =>
          (await app.inject({ url: "/api/obs/status" })).json().status
            .connectionState,
      )
      .toBe("disconnected")
  } finally {
    for (const socket of server.clients) socket.terminate()
    server.close()
  }
})

it("rejects browser commands from unrelated origins", async () => {
  const result = await app.inject({
    method: "POST",
    url: "/api/connectors/obs/disconnect",
    headers: { origin: "https://unrelated.invalid" },
  })
  expect(result.statusCode).toBe(403)
})
