import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { WebSocket } from "ws"
import { WsHub } from "./ws-hub"

describe("WsHub overlay lifecycle", () => {
  let server: Server
  let hub: WsHub
  let port: number
  const sockets: WebSocket[] = []

  beforeEach(async () => {
    server = createServer()
    hub = new WsHub(() => "overlay-secret")
    server.on("upgrade", (request, socket, head) => hub.handleUpgrade(request, socket, head))
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    port = (server.address() as AddressInfo).port
  })

  afterEach(async () => {
    sockets.forEach((socket) => socket.close())
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  it("memicu callback dan broadcast saat token valid", async () => {
    const connected = vi.fn()
    hub.onOverlayConnect(connected)
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?channel=overlay&token=overlay-secret`)
    sockets.push(socket)
    await once(socket, "open")

    expect(connected).toHaveBeenCalledOnce()
    expect(hub.clientCount("overlay")).toBe(1)

    const packetPromise = once(socket, "message")
    const event = {
      id: randomUUID(),
      source: "simulator" as const,
      type: "chat" as const,
      timestamp: Date.now(),
      message: "Halo",
    }
    const recipients = hub.broadcastPacket("overlay", {
      type: "overlay.alert",
      command: {
        type: "alert",
        id: event.id,
        event,
        durationMs: 5000,
      },
    })
    const [payload] = await packetPromise

    expect(recipients).toBe(1)
    expect(JSON.parse(payload.toString())).toMatchObject({
      type: "overlay.alert",
      command: { event: { id: event.id } },
    })
  })

  it("menolak token invalid tanpa callback", async () => {
    const connected = vi.fn()
    hub.onOverlayConnect(connected)
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?channel=overlay&token=salah`)
    sockets.push(socket)
    const [code] = await once(socket, "close")

    expect(code).toBe(1008)
    expect(connected).not.toHaveBeenCalled()
    expect(hub.clientCount("overlay")).toBe(0)
  })
})
