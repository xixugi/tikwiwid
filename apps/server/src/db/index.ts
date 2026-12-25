import { and, desc, eq } from "drizzle-orm"
import type { AppEvent } from "@tikwiwid/shared"
import { eventsLog, settings } from "./schema"
import { db } from "./migrate"
export { db, closeDatabase } from "./migrate"

export function insertEvent(
  event: AppEvent & { serviceTransactionId?: string },
): void {
  try {
    db.insert(eventsLog)
      .values({
        id: event.id,
        source: event.source,
        type: event.type,
        payload: JSON.stringify(event),
        timestamp: new Date(event.timestamp),
        serviceTransactionId: event.serviceTransactionId,
      })
      .run()
  } catch (error) {
    // Check if this is a unique constraint violation (duplicate donation)
    const errorMsg = (error as any)?.message || ""
    if (errorMsg.includes("UNIQUE constraint failed")) {
      // Silently ignore duplicate donations - the webhook was retried
      // Log this via caller if needed
      throw new Error(`Duplicate event: ${event.serviceTransactionId}`)
    }
    throw error
  }
}

export function listEvents(limit = 50): AppEvent[] {
  const safeLimit = Math.min(Math.max(limit, 1), 500)
  const rows = db
    .select()
    .from(eventsLog)
    .orderBy(desc(eventsLog.timestamp))
    .limit(safeLimit)
    .all()
  return rows.map((row) => JSON.parse(row.payload) as AppEvent).reverse()
}

export function getSetting(key: string): string | undefined {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value
}

export function setSetting(key: string, value: string): void {
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run()
}

// The existing unique (source, service_transaction_id) index survives reconnects.
export function insertLiveEvent(event: AppEvent, key?: string): boolean {
  return (
    db
      .insert(eventsLog)
      .values({
        id: event.id,
        source: event.source,
        type: event.type,
        payload: JSON.stringify(event),
        timestamp: new Date(event.timestamp),
        serviceTransactionId: key,
      })
      .onConflictDoNothing()
      .run().changes === 1
  )
}

export function storeDonation(
  event: Extract<AppEvent, { type: "donation" }>,
  transactionId: string,
) {
  return db.transaction((tx) => {
    const row = tx
      .insert(eventsLog)
      .values({
        id: event.id,
        source: event.source,
        type: event.type,
        payload: JSON.stringify(event),
        timestamp: new Date(event.timestamp),
        createdAt: Date.now(),
        serviceTransactionId: transactionId,
      })
      .onConflictDoNothing()
      .returning({ id: eventsLog.id })
      .get()
    if (row) return { eventId: row.id, duplicate: false }
    const existing = tx
      .select({ id: eventsLog.id })
      .from(eventsLog)
      .where(
        and(
          eq(eventsLog.source, event.source),
          eq(eventsLog.serviceTransactionId, transactionId),
        ),
      )
      .get()
    if (!existing) throw new Error("Donation persistence conflict")
    return { eventId: existing.id, duplicate: true }
  })
}

export function lastDonationAt(source: string) {
  return (
    db
      .select({ received: eventsLog.createdAt })
      .from(eventsLog)
      .where(and(eq(eventsLog.source, source), eq(eventsLog.type, "donation")))
      .orderBy(desc(eventsLog.createdAt))
      .limit(1)
      .get()?.received ?? undefined
  )
}
