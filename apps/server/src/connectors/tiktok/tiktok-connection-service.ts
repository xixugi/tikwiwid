import type { AppEvent } from "@tikwiwid/shared"
import type { LiveSource, LiveSourceStatus } from "./live-source"

type IngestEvent = (event: AppEvent) => Promise<void>
type TimerHandle = ReturnType<typeof setTimeout>

type ServiceOptions = {
  ingest: IngestEvent
  initialUsername?: string
  now?: () => number
  schedule?: (callback: () => void, delay: number) => TimerHandle
  cancelSchedule?: (timer: TimerHandle) => void
}

export class TikTokConnectionService {
  private currentStatus: LiveSourceStatus = {
    state: "disconnected",
    username: null,
    error: null,
    nextRetryAt: null,
    connectedAt: null,
  }
  private desiredConnection = false
  private retryCount = 0
  private retryTimer: TimerHandle | null = null
  private readonly now: () => number
  private readonly schedule: (callback: () => void, delay: number) => TimerHandle
  private readonly cancelSchedule: (timer: TimerHandle) => void

  constructor(
    private readonly source: LiveSource,
    private readonly options: ServiceOptions,
  ) {
    this.now = options.now ?? Date.now
    this.schedule = options.schedule ?? setTimeout
    this.cancelSchedule = options.cancelSchedule ?? clearTimeout
    source.onEvent((event) => options.ingest(event))
    source.onStatus((signal) => {
      if (!this.desiredConnection) return
      if (signal.type === "connected") {
        this.retryCount = 0
        this.setStatus({ state: "connected", error: null, nextRetryAt: null, connectedAt: this.now() })
        return
      }
      if (signal.type === "stream_ended") {
        this.desiredConnection = false
        this.clearRetry()
        this.setStatus({
          state: "disconnected",
          error: "Live TikTok telah berakhir",
          nextRetryAt: null,
          connectedAt: null,
        })
        return
      }
      this.queueReconnect(signal.reason)
    })
    source.onError((error) => {
      if (!this.desiredConnection) return
      this.setStatus({ error: this.friendlyError(error) })
    })
    if (options.initialUsername) {
      this.setStatus({ username: options.initialUsername })
    }
  }

  async connect(username: string): Promise<LiveSourceStatus> {
    this.desiredConnection = true
    this.retryCount = 0
    this.clearRetry()
    this.setStatus({
      state: "connecting",
      username,
      error: null,
      nextRetryAt: null,
      connectedAt: null,
    })
    void this.tryConnect()
    return this.status()
  }

  async disconnect(): Promise<LiveSourceStatus> {
    this.desiredConnection = false
    this.clearRetry()
    await this.source.disconnect()
    this.setStatus({
      state: "disconnected",
      error: null,
      nextRetryAt: null,
      connectedAt: null,
    })
    return this.status()
  }

  status(): LiveSourceStatus {
    return { ...this.currentStatus }
  }

  private async tryConnect(): Promise<void> {
    const username = this.currentStatus.username
    if (!this.desiredConnection || !username) return

    try {
      await this.source.connect(username)
      if (!this.desiredConnection) {
        await this.source.disconnect()
        return
      }
      this.retryCount = 0
      this.setStatus({
        state: "connected",
        error: null,
        nextRetryAt: null,
        connectedAt: this.now(),
      })
    } catch (error) {
      if (!this.desiredConnection) return
      this.queueReconnect(this.friendlyError(error))
    }
  }

  private queueReconnect(error?: string): void {
    if (!this.desiredConnection || this.retryTimer) return
    const delay = Math.min(1000 * 2 ** this.retryCount, 30_000)
    this.retryCount += 1
    const nextRetryAt = this.now() + delay
    this.setStatus({
      state: "reconnecting",
      error: error || "Koneksi TikTok terputus",
      nextRetryAt,
      connectedAt: null,
    })
    this.retryTimer = this.schedule(() => {
      this.retryTimer = null
      if (!this.desiredConnection) return
      this.setStatus({ state: "connecting", nextRetryAt: null })
      void this.tryConnect()
    }, delay)
  }

  private clearRetry(): void {
    if (!this.retryTimer) return
    this.cancelSchedule(this.retryTimer)
    this.retryTimer = null
  }

  private setStatus(patch: Partial<LiveSourceStatus>): void {
    this.currentStatus = { ...this.currentStatus, ...patch }
  }

  private friendlyError(error: unknown): string {
    const message = error instanceof Error ? error.message : ""
    if (error instanceof Error && error.name === "UserOfflineError") {
      return "Akun belum sedang live. Tikwiwid akan mencoba kembali."
    }
    if (message.toLowerCase().includes("offline")) {
      return "Akun belum sedang live. Tikwiwid akan mencoba kembali."
    }
    return "Koneksi TikTok gagal. Tikwiwid akan mencoba kembali."
  }
}
