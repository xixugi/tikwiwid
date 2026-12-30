import type { AppEvent } from "@tikwiwid/shared"

export type LiveSourceState = "disconnected" | "connecting" | "connected" | "reconnecting"

export type LiveSourceStatus = {
  state: LiveSourceState
  username: string | null
  error: string | null
  nextRetryAt: number | null
  connectedAt: number | null
}

export type LiveSourceSignal =
  | { type: "connected" }
  | { type: "stream_ended" }
  | { type: "disconnected"; reason?: string }

export interface LiveSource {
  connect(username: string): Promise<void>
  disconnect(): Promise<void>
  onEvent(handler: (event: AppEvent) => void | Promise<void>): () => void
  onStatus(handler: (status: LiveSourceSignal) => void): () => void
  onError(handler: (error: Error) => void): () => void
}
