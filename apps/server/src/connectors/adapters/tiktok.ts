import { WebcastPushConnection as TikTokLiveConnection } from "tiktok-live-connector"
import {
  BaseConnector,
  ConnectionState,
  type ConnectorConfig,
  type ConnectorEvent,
} from "../base"
import { normalizeTikTok, type LiveMessage } from "../tiktok-normalize"

/**
 * TikTok LIVE specific event types
 */
export enum TikTokEventType {
  USER_JOIN = "tiktok:user_join",
  USER_LEAVE = "tiktok:user_leave",
  LIKE = "tiktok:like",
  CHAT = "tiktok:chat",
  GIFT = "tiktok:gift",
  GIFT_COMBO = "tiktok:gift_combo",
  FOLLOW = "tiktok:follow",
  SHARE = "tiktok:share",
  CONNECTION_STATE = "tiktok:connection_state",
}

/**
 * TikTok configuration interface
 */
export interface TikTokConnectorConfig extends ConnectorConfig {
  uniqueId: string
  onLive?: (message: LiveMessage) => Promise<void>
}

/**
 * User join event payload
 */
export interface UserJoinPayload {
  userId: string
  nickname: string
  uniqueId: string
  profilePictureUrl?: string
  isFollower: boolean
  isModerator: boolean
  isNewUser: boolean
}

/**
 * Chat message payload
 */
export interface ChatPayload {
  userId: string
  nickname: string
  uniqueId: string
  message: string
  profilePictureUrl?: string
  isModerator: boolean
}

/**
 * Like event payload
 */
export interface LikePayload {
  userId: string
  nickname: string
  uniqueId: string
  likeCount: number
  totalLikeCount?: number
}

/**
 * Gift event payload
 */
export interface GiftPayload {
  userId: string
  nickname: string
  uniqueId: string
  giftId: number
  giftName: string
  giftCount: number
  diamondCost: number
  totalDiamondCost: number
  isStreakGift: boolean
  streakId?: string
}

/**
 * Gift combo payload (gift streak ending)
 */
export interface GiftComboPayload {
  userId: string
  nickname: string
  uniqueId: string
  giftId: number
  giftName: string
  comboCount: number
  totalDiamondCost: number
}

/**
 * Follow event payload
 */
export interface FollowPayload {
  userId: string
  nickname: string
  uniqueId: string
  profilePictureUrl?: string
}

/**
 * User leave event payload
 */
export interface UserLeavePayload {
  userId: string
  nickname: string
  uniqueId: string
}

type Client = InstanceType<typeof TikTokLiveConnection>

export class TikTokConnector extends BaseConnector<
  TikTokConnectorConfig,
  ConnectorEvent
> {
  private connection?: Client
  private cancel?: () => void

  constructor(config: TikTokConnectorConfig) {
    super({
      enableAutoReconnect: true,
      reconnectStrategy: {
        initialDelayMs: 5000,
        maxDelayMs: 30000,
        backoffMultiplier: 2,
        maxAttempts: 3,
      },
      ...config,
    })
  }

  getConnectorName() {
    return `TikTokConnector(${this.config.uniqueId})`
  }

  private detach() {
    this.clearReconnectTimer()
    const client = this.connection
    this.connection = undefined
    this.cancel?.()
    this.cancel = undefined
    if (!client) return
    client.removeAllListeners()
    // The SDK may emit an error after an in-flight handshake has been cancelled.
    client.on("error", () => {})
    client.disconnect()
  }

  private retry() {
    const strategy = this.config.reconnectStrategy!
    if (
      !this.config.enableAutoReconnect ||
      (strategy.maxAttempts !== null &&
        this.status.reconnectAttempts >= strategy.maxAttempts)
    ) {
      this.setConnectionState(ConnectionState.ERROR)
      return
    }
    const delay = Math.min(
      strategy.maxDelayMs,
      strategy.initialDelayMs *
        strategy.backoffMultiplier ** this.status.reconnectAttempts,
    )
    this.status.reconnectAttempts++
    this.setConnectionState(ConnectionState.RECONNECTING)
    this.reconnectTimer = setTimeout(() => void this.connect(), delay)
  }

  async connect(): Promise<void> {
    if (this.connection) return
    const retrying =
      this.status.connectionState === ConnectionState.RECONNECTING
    this.clearReconnectTimer()
    this.setConnectionState(
      retrying ? ConnectionState.RECONNECTING : ConnectionState.CONNECTING,
    )
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const client = new TikTokLiveConnection(this.config.uniqueId, {
        processInitialData: false,
      })
      this.connection = client
      const cancelled = new Promise<null>((resolve) => {
        this.cancel = () => resolve(null)
      })
      const lost = () => {
        if (this.connection !== client) return
        this.detach()
        this.status.reason = "interrupted"
        this.retry()
      }
      client.on("streamEnd", () => {
        if (this.connection !== client) return
        this.detach()
        this.status.reason = "ended"
        this.setConnectionState(ConnectionState.DISCONNECTED)
      })
      client.on("disconnected", lost)
      client.on("error", () => {
        // During the handshake connect() rejects with the provider's reason.
        if (this.status.connectionState === ConnectionState.CONNECTED) lost()
      })
      const handshake = client.connect().then((state) => {
        if (this.connection !== client) {
          client.disconnect()
          return null
        }
        return state
      })
      const state = await Promise.race([
        handshake,
        cancelled,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("timeout")), 14000)
        }),
      ])
      if (!state || this.connection !== client) return
      const room = String(state.roomId || this.config.uniqueId.toLowerCase())
      for (const kind of ["chat", "gift", "roomUser"] as const) {
        client.on(kind, (raw: unknown) => {
          if (
            this.connection !== client ||
            this.status.connectionState !== ConnectionState.CONNECTED
          )
            return
          const message = normalizeTikTok(kind, raw, room)
          if (!message) return
          const event = message.event
          this.emitEvent({
            type:
              event.type === "chat"
                ? TikTokEventType.CHAT
                : event.type === "gift"
                  ? TikTokEventType.GIFT
                  : "tiktok:viewer_count",
            source: "tiktok",
            timestamp: event.timestamp,
            payload: event,
          })
          void this.config.onLive?.(message).catch(() => {
            if (this.connection !== client) return
            this.detach()
            this.status.reason = "unavailable"
            this.setConnectionState(ConnectionState.ERROR)
          })
        })
      }
      this.status.reason = undefined
      this.status.reconnectAttempts = 0
      this.setConnectionState(ConnectionState.CONNECTED)
    } catch (error) {
      this.detach()
      const text = error instanceof Error ? error.message : ""
      this.status.reason = /live has ended/i.test(text)
        ? "ended"
        : /offline|not live/i.test(text)
          ? "offline"
          : "unavailable"
      if (retrying && this.status.reason === "unavailable") this.retry()
      else this.setConnectionState(ConnectionState.ERROR)
    } finally {
      clearTimeout(timer)
    }
  }

  async disconnect() {
    this.detach()
    this.status.reason = undefined
    this.status.reconnectAttempts = 0
    this.setConnectionState(ConnectionState.DISCONNECTED)
  }
  override destroy() {
    void this.disconnect()
    super.destroy()
  }
}
