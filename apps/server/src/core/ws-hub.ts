import { timingSafeEqual } from "node:crypto"
import type { IncomingMessage } from "node:http"
import type { Duplex } from "node:stream"
import { WebSocket, WebSocketServer } from "ws"
import {
  widgetKindSchema,
  defaultWidgetConfig,
  type WidgetConfig,
  type WidgetKind,
  type AppEvent,
} from "@tikwiwid/shared"

type Channel = "dashboard" | "overlay"
type OverlayConnectHandler = () => void

export class WsHub {
  private readonly server: WebSocketServer
  private readonly channels = new Map<Channel, Set<WebSocket>>()
  private readonly overlayConnectHandlers = new Set<OverlayConnectHandler>()

  private healthy = true

  private subscriptions = new WeakMap<
    WebSocket,
    { kind: WidgetKind; preview: boolean }
  >()
  constructor(
    getOverlayToken: () => string | undefined,
    private config: (kind: WidgetKind) => WidgetConfig = () =>
      defaultWidgetConfig,
    composition?: (id:string)=>string | undefined,
  ) {
    this.channels.set("dashboard", new Set())
    this.channels.set("overlay", new Set())
    this.server = new WebSocketServer({ noServer: true })

    this.server.on("error", () => {
      this.healthy = false
    })
    this.server.on("close", () => {
      this.healthy = false
    })
    this.server.on("connection", (socket, request) => {
      const channel = this.getChannel(request)
      if (!channel) {
        socket.close(1008, "Kanal tidak valid")
        return
      }
      if (channel === "overlay") {
        const params = new URL(request.url ?? "", "http://localhost")
          .searchParams
        const provided = params.get("token")
        const kind = widgetKindSchema.safeParse(params.get("widget"))
        if (!kind.success) {
          socket.close(1008, "Widget tidak valid")
          return
        }
        const expected = getOverlayToken()
        if (!provided || !expected || !this.safeEqual(provided, expected)) {
          socket.close(1008, "Token overlay tidak valid")
          return
        }
        this.subscriptions.set(socket, {
          kind: kind.data,
          preview: params.get("preview") === "1",
        })
        const id = params.get("composition")
        if (id) {
          const data = /^[a-f0-9-]{36}$/.test(id) ? composition?.(id) : null
          if (!data) return socket.close(1008, "Composition unavailable")
          socket.send(JSON.stringify({type:"composition",scene:JSON.parse(data)}))
        } else socket.send(this.configPacket(kind.data))
      }
      this.channels.get(channel)?.add(socket)
      socket.on("close", () => this.channels.get(channel)?.delete(socket))
      socket.on("error", () => this.channels.get(channel)?.delete(socket))
      if (channel === "overlay") {
        for (const handler of this.overlayConnectHandlers) handler()
      }
    })
  }

  getHealth() {
    let connectedClients = 0
    for (const sockets of this.channels.values()) {
      for (const socket of sockets) {
        if (socket.readyState === WebSocket.OPEN) connectedClients++
      }
    }
    return { healthy: this.healthy, connectedClients }
  }

  close() {
    this.healthy = false
    for (const socket of this.server.clients) socket.terminate()
    this.server.close()
  }

  handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    this.server.handleUpgrade(request, socket, head, (webSocket) => {
      this.server.emit("connection", webSocket, request)
    })
  }

  private configPacket(widget: WidgetKind) {
    return JSON.stringify({
      type: "widget_config",
      widget,
      config: this.config(widget),
    })
  }
  pushConfig(kind: WidgetKind) {
    this.send(
      "overlay",
      this.configPacket(kind),
      (socket) => this.subscriptions.get(socket)?.kind === kind,
    )
  }
  broadcast(channel: Channel, event: AppEvent): void {
    this.send(channel, JSON.stringify({ type: "event", event }), (socket) => {
      if (channel === "dashboard") return true
      const sub = this.subscriptions.get(socket)
      return (
        sub?.preview === (event.source === "simulator") &&
        (sub.kind !== "chat" || event.type === "chat")
      )
    })
  }

  sendOverlayAction(action: import("@tikwiwid/shared").RuleAction) {
    this.send(
      "overlay",
      JSON.stringify({ type: "rule_action", action }),
      (socket) => {
        const sub = this.subscriptions.get(socket)
        return sub?.kind === "alert" && !sub.preview
      },
    )
  }

  private send(
    channel: Channel,
    payload: string,
    allow: (socket: WebSocket) => boolean,
  ) {
    for (const socket of this.channels.get(channel) ?? []) {
      if (socket.readyState === WebSocket.OPEN && allow(socket))
        socket.send(payload)
    }
    return recipients
  }

  private getChannel(request: IncomingMessage): Channel | undefined {
    const channel = new URL(
      request.url ?? "",
      "http://localhost",
    ).searchParams.get("channel")
    return channel === "dashboard" || channel === "overlay"
      ? channel
      : undefined
  }

  private safeEqual(left: string, right: string): boolean {
    const leftBuffer = Buffer.from(left)
    const rightBuffer = Buffer.from(right)
    return (
      leftBuffer.length === rightBuffer.length &&
      timingSafeEqual(leftBuffer, rightBuffer)
    )
  }
}
