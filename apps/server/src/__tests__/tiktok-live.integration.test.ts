import { afterAll, beforeAll, expect, it, vi } from "vitest"
import { once } from "node:events"
import { WebSocket } from "ws"
import { mkdtempSync, rmSync } from "node:fs"
import { join } from "node:path"
import { tmpdir } from "node:os"
import type { AppEvent } from "@tikwiwid/shared"
import type { EventEmitter } from "node:events"

const sdk = vi.hoisted(() => ({ clients: [] as EventEmitter[], failure: "" }))
vi.mock("tiktok-live-connector", async () => {
  const { EventEmitter } = await import("node:events")
  return {
    WebcastPushConnection: class extends EventEmitter {
      constructor(
        public username: string,
        public options: unknown,
      ) {
        super()
        sdk.clients.push(this)
      }
      async connect() {
        if (sdk.failure) throw new Error(sdk.failure)
        return { roomId: "1234" }
      }
      disconnect() {
        this.emit("disconnected")
      }
    },
  }
})
const dir = mkdtempSync(join(tmpdir(), "tiktok-room-"))
let app: typeof import("../index").app
const act = (action: string) =>
  app.inject({ method: "POST", url: "/api/connectors/tiktok/" + action })
const status = async () =>
  (await app.inject({ url: "/api/connectors/tiktok/status" })).json().status
const current = () => sdk.clients.at(-1)!
const sender = {
  userId: "22",
  nickname: "Lina",
  uniqueId: "lina",
  msgId: "934",
}
const history = async () =>
  (await app.inject({ url: "/api/events" })).json().events as AppEvent[]
beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", join(dir, "live.db"))
  vi.stubEnv("OVERLAY_TOKEN", "test-room-token")
  vi.stubEnv("LOG_LEVEL", "fatal")
  app = (await import("../index")).app
  await app.listen({ host: "127.0.0.1", port: 0 })
  await app.inject({
    method: "PUT",
    url: "/api/connections/tiktok",
    payload: { username: "host_live" },
  })
})
afterAll(async () => {
  await app?.close()
  vi.unstubAllEnvs()
  rmSync(dir, { recursive: true, force: true })
})

it("persists and broadcasts once to both WS channels even after replay", async () => {
  const address = app.server.address()
  if (!address || typeof address === "string") throw Error("port")
  const received: AppEvent[][] = [[], []]
  const sockets = ["dashboard", "overlay&widget=alert&token=test-room-token"].map(
    (channel, i) => {
      const socket = new WebSocket(
        `ws://127.0.0.1:${address.port}/ws?channel=${channel}`,
      )
      socket.on("message", (data) => {
        const packet = JSON.parse(data.toString())
        if (packet.type === "event") received[i].push(packet.event)
      })
      return socket
    },
  )
  try {
    await Promise.all(sockets.map((socket) => once(socket, "open")))
    expect((await act("connect")).statusCode).toBe(200)
    const first = current()
    expect(first).toMatchObject({
      username: "host_live",
      options: { processInitialData: false },
    })
    const chat = { ...sender, comment: "Halo" }
    const gift = {
      ...sender,
      msgId: "935",
      giftType: 1,
      groupId: "300",
      repeatCount: 4,
      giftId: 9,
      giftName: "Rose",
      diamondCount: 2,
    }
    first.emit("gift", { ...gift, repeatEnd: false })
    first.emit("chat", { comment: "bad" })
    expect(await history()).toHaveLength(0)
    first.emit("chat", chat)
    first.emit("gift", { ...gift, repeatEnd: true })
    first.emit("roomUser", { viewerCount: 15 })
    expect((await act("reconnect")).statusCode).toBe(200)
    first.emit("chat", { ...chat, msgId: "stale" })
    current().emit("chat", chat)
    current().emit("gift", { ...gift, msgId: "936", repeatEnd: true })
    current().emit("roomUser", { viewerCount: 15 })
    current().emit("chat", { ...chat, msgId: "937" })
    current().emit("streamEnd", { action: 3 })
    current().emit("disconnected")
    current().emit("chat", { ...chat, msgId: "late" })
    expect(await status()).toMatchObject({
      connectionState: "disconnected",
      reason: "ended",
    })
    await expect
      .poll(() => received.map((events) => events.length))
      .toEqual([4, 4])
    expect(received[0]).toEqual(received[1])
    expect(received[0].map((event) => event.type)).toEqual([
      "chat",
      "gift",
      "viewer_count",
      "chat",
    ])
    const rows = await history()
    expect(rows).toHaveLength(4)
    expect(rows).toEqual(expect.arrayContaining(received[0]))
  } finally {
    for (const socket of sockets) socket.terminate()
    await act("disconnect")
  }
})
it("distinguishes offline, ended and transient errors without echoing SDK details", async () => {
  for (const [failure, reason] of [
    ["User might be offline.", "offline"],
    ["LIVE has ended", "ended"],
    ["internal private error", "unavailable"],
  ]) {
    sdk.failure = failure
    const reply = await act("connect")
    expect(reply.statusCode).toBe(502)
    expect(reply.body).not.toContain(failure)
    expect((await status()).reason).toBe(reason)
  }
  sdk.failure = ""
})
it("retries one lost connection and cancels pending retries on disconnect", async () => {
  sdk.failure = ""
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  try {
    await act("connect")
    const first = current()
    first.emit("disconnected")
    first.emit("disconnected")
    expect((await status()).connectionState).toBe("reconnecting")
    await vi.advanceTimersByTimeAsync(5000)
    expect(current()).not.toBe(first)
    expect((await status()).connectionState).toBe("connected")
    current().emit("disconnected")
    const count = sdk.clients.length
    await act("disconnect")
    await vi.advanceTimersByTimeAsync(60000)
    expect(sdk.clients.length).toBe(count)
    expect((await status()).connectionState).toBe("disconnected")
  } finally {
    vi.useRealTimers()
  }
})

it("stops after three failed retries and never retries an ended LIVE", async () => {
  sdk.failure = ""
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  try {
    await act("connect")
    const count = sdk.clients.length
    sdk.failure = "network unavailable"
    current().emit("disconnected")
    await vi.advanceTimersByTimeAsync(90000)
    expect(sdk.clients).toHaveLength(count + 3)
    expect((await status()).connectionState).toBe("error")
    sdk.failure = ""
    await act("connect")
    current().emit("streamEnd")
    await vi.advanceTimersByTimeAsync(90000)
    expect(sdk.clients).toHaveLength(count + 4)
    expect((await status()).reason).toBe("ended")
  } finally {
    sdk.failure = ""
    vi.useRealTimers()
    await act("disconnect")
  }
})
