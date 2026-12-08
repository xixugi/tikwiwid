import { timingSafeEqual } from "node:crypto"
import type { IncomingMessage } from "node:http"
import type { Duplex } from "node:stream"
import { WebSocket, WebSocketServer } from "ws"
import type { AppEvent } from "@tikwiwid/shared"

type Channel = "dashboard" | "overlay"

export class WsHub {
  private readonly server: WebSocketServer
  private readonly channels = new Map<Channel, Set<WebSocket>>()

  constructor(getOverlayToken: () => string | undefined) {
    this.channels.set("dashboard", new Set())
    this.channels.set("overlay", new Set())
    this.server = new WebSocketServer({ noServer: true })

    this.server.on("connection", (socket, request) => {
      const channel = this.getChannel(request)
      if (!channel) {
        socket.close(1008, "Kanal tidak valid")
        return
      }
      if (channel === "overlay") {
        const provided = new URL(request.url ?? "", "http://localhost").searchParams.get("token")
        const expected = getOverlayToken()
        if (!provided || !expected || !this.safeEqual(provided, expected)) {
          socket.close(1008, "Token overlay tidak valid")
          return
        }
      }
      this.channels.get(channel)?.add(socket)
      socket.on("close", () => this.channels.get(channel)?.delete(socket))
      socket.on("error", () => this.channels.get(channel)?.delete(socket))
    })
  }

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.server.handleUpgrade(request, socket, head, (webSocket) => {
      this.server.emit("connection", webSocket, request)
    })
  }

  broadcast(channel: Channel, event: AppEvent): void {
    const payload = JSON.stringify({ type: "event", event })
    for (const socket of this.channels.get(channel) ?? []) {
      if (socket.readyState === WebSocket.OPEN) socket.send(payload)
    }
  }

  private getChannel(request: IncomingMessage): Channel | undefined {
    const channel = new URL(request.url ?? "", "http://localhost").searchParams.get("channel")
    return channel === "dashboard" || channel === "overlay" ? channel : undefined
  }

  private safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left)
    const rightBuffer = Buffer.from(right)
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
  }
}
