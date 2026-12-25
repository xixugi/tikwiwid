import type { AppEvent } from "@tikwiwid/shared"

type EventHandler = (event: AppEvent) => void | Promise<void>

export class TypedEventBus {
  private readonly handlers = new Set<EventHandler>()
  private readonly seenEventIds = new Set<string>()

  getSubscriberCount(): number {
    return this.handlers.size
  }

  subscribe(handler: EventHandler): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  async publish(event: AppEvent): Promise<boolean> {
    if (this.seenEventIds.has(event.id)) return false
    this.seenEventIds.add(event.id)
    if (this.seenEventIds.size > 5000) {
      const oldest = this.seenEventIds.values().next().value
      if (oldest) this.seenEventIds.delete(oldest)
    }
    await Promise.all(Array.from(this.handlers, (handler) => handler(event)))
    return true
  }
}
