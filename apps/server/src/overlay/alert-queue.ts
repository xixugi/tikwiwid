import type { AppEvent, OverlayAlertCommand } from "@tikwiwid/shared"

type DeliverAlert = (command: OverlayAlertCommand) => number
type TimerHandle = ReturnType<typeof setTimeout>

interface AlertQueueOptions {
  schedule?: (callback: () => void, milliseconds: number) => TimerHandle
  cancel?: (handle: TimerHandle) => void
  gapMs?: number
}

const alertTypes = new Set<AppEvent["type"]>([
  "chat",
  "gift",
  "follow",
  "share",
  "join",
  "donation",
])

export function toOverlayAlert(event: AppEvent): OverlayAlertCommand | null {
  if (!alertTypes.has(event.type)) return null

  return {
    type: "alert",
    id: event.id,
    event,
    durationMs: 5000,
  }
}

export class AlertQueue {
  private readonly pending: OverlayAlertCommand[] = []
  private readonly schedule: NonNullable<AlertQueueOptions["schedule"]>
  private readonly cancel: NonNullable<AlertQueueOptions["cancel"]>
  private readonly gapMs: number
  private activeTimer: TimerHandle | undefined

  constructor(private readonly deliver: DeliverAlert, options: AlertQueueOptions = {}) {
    this.schedule = options.schedule ?? ((callback, milliseconds) => setTimeout(callback, milliseconds))
    this.cancel = options.cancel ?? ((handle) => clearTimeout(handle))
    this.gapMs = options.gapMs ?? 300
  }

  get length(): number {
    return this.pending.length
  }

  enqueue(event: AppEvent): void {
    const command = toOverlayAlert(event)
    if (!command) return

    this.pending.push(command)
    this.resume()
  }

  resume(): void {
    if (this.activeTimer || this.pending.length === 0) return

    const command = this.pending[0]
    if (this.deliver(command) === 0) return

    this.pending.shift()
    this.activeTimer = this.schedule(() => {
      this.activeTimer = undefined
      this.resume()
    }, command.durationMs + this.gapMs)
  }

  clear(): void {
    if (this.activeTimer) this.cancel(this.activeTimer)
    this.activeTimer = undefined
    this.pending.length = 0
  }
}
