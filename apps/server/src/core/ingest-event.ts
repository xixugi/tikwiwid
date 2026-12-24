import type { AppEvent } from "@tikwiwid/shared"

type InsertEvent = (event: AppEvent) => boolean
type PublishEvent = (event: AppEvent) => Promise<void>

export function createEventIngestor(insert: InsertEvent, publish: PublishEvent) {
  return async (event: AppEvent): Promise<void> => {
    if (insert(event)) await publish(event)
  }
}
