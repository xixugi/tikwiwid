import type { AppEvent } from "@tikwiwid/shared"

type EventHandler = (event: AppEvent) => void | Promise<void>

export class TypedEventBus {
  private readonly handlers = new Set<EventHandler>()

  subscribe(handler: EventHandler): () => void {
    this.handlers.add(handler)
    return () => this.handlers.delete(handler)
  }

  async publish(event: AppEvent): Promise<void> {
    await Promise.all(Array.from(this.handlers, (handler) => handler(event)))
  }
}
