import type { AppEvent } from "@tikwiwid/shared"
import { ControlEvent, TikTokLiveConnection, WebcastEvent } from "tiktok-live-connector"
import type { LiveSource, LiveSourceSignal } from "./live-source"
import { normalizeTikTokEvent, type TikTokEventType } from "./normalizer"

type EventHandler = (event: AppEvent) => void | Promise<void>

export class TikTokLiveSource implements LiveSource {
  private connection: TikTokLiveConnection | null = null
  private readonly eventHandlers = new Set<EventHandler>()
  private readonly statusHandlers = new Set<(status: LiveSourceSignal) => void>()
  private readonly errorHandlers = new Set<(error: Error) => void>()

  async connect(username: string): Promise<void> {
    await this.disconnect()

    const connection = new TikTokLiveConnection(username, {
      enableExtendedGiftInfo: true,
      processInitialData: false,
    })
    this.connection = connection
    this.registerEvents(connection)
    await connection.connect()
  }

  async disconnect(): Promise<void> {
    const current = this.connection
    this.connection = null
    if (current) await current.disconnect()
  }

  onEvent(handler: EventHandler): () => void {
    this.eventHandlers.add(handler)
    return () => this.eventHandlers.delete(handler)
  }

  onStatus(handler: (status: LiveSourceSignal) => void): () => void {
    this.statusHandlers.add(handler)
    return () => this.statusHandlers.delete(handler)
  }

  onError(handler: (error: Error) => void): () => void {
    this.errorHandlers.add(handler)
    return () => this.errorHandlers.delete(handler)
  }

  private registerEvents(connection: TikTokLiveConnection): void {
    connection.on(ControlEvent.DISCONNECTED, ({ reason }) => {
      if (this.connection !== connection) return
      this.emitStatus({ type: "disconnected", reason })
    })
    connection.on(ControlEvent.ERROR, (error: unknown) => {
      if (this.connection !== connection) return
      this.emitError(error instanceof Error ? error : new Error("Koneksi TikTok bermasalah"))
    })

    this.forward(connection, WebcastEvent.CHAT, "chat")
    this.forward(connection, WebcastEvent.GIFT, "gift")
    this.forward(connection, WebcastEvent.FOLLOW, "follow")
    this.forward(connection, WebcastEvent.SHARE, "share")
    this.forward(connection, WebcastEvent.MEMBER, "member")
    this.forward(connection, WebcastEvent.LIKE, "like")
    this.forward(connection, WebcastEvent.ROOM_USER, "roomUser")

    connection.on(WebcastEvent.STREAM_END, async (payload: unknown) => {
      if (this.connection !== connection) return
      try {
        const event = normalizeTikTokEvent("streamEnd", payload)
        if (event) {
          await Promise.all(Array.from(this.eventHandlers, (handler) => handler(event)))
        }
      } catch (error) {
        this.emitError(error instanceof Error ? error : new Error("Event TikTok tidak valid"))
      } finally {
        this.emitStatus({ type: "stream_ended" })
      }
    })
  }

  private forward(
    connection: TikTokLiveConnection,
    webcastEvent: WebcastEvent,
    eventType: TikTokEventType,
  ): void {
    connection.on(webcastEvent, async (payload: unknown) => {
      if (this.connection !== connection) return
      try {
        const event = normalizeTikTokEvent(eventType, payload)
        if (!event) return
        await Promise.all(Array.from(this.eventHandlers, (handler) => handler(event)))
      } catch (error) {
        this.emitError(error instanceof Error ? error : new Error("Event TikTok tidak valid"))
      }
    })
  }

  private emitStatus(status: LiveSourceSignal): void {
    for (const handler of this.statusHandlers) handler(status)
  }

  private emitError(error: Error): void {
    for (const handler of this.errorHandlers) handler(error)
  }
}
