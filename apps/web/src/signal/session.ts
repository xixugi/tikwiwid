import type { AppEvent, WidgetKind } from "@tikwiwid/shared"

// Retain contributions to session totals without keeping a full chat history.
export function appendEvent(kind: WidgetKind, previous: AppEvent[], event: AppEvent): AppEvent[] {
  const last = previous.at(-1)
  if (kind === "donation-goal" && event.type === "donation") {
    return [{ ...event, amount: event.amount + (last?.type === "donation" ? last.amount : 0) }]
  }
  if ((kind === "gift-goal" || kind === "stream-boss") && event.type === "gift") {
    return [{ ...event, count: event.count + (last?.type === "gift" ? last.count : 0) }]
  }
  if (kind === "leaderboard" && event.type === "donation") {
    const found = previous.find((e) => e.type === "donation" && e.donorName === event.donorName)
    return [
      ...previous.filter((e) => e !== found),
      { ...event, amount: event.amount + (found?.type === "donation" ? found.amount : 0) },
    ]
  }
  if (kind === "follower-goal" || kind === "subscriber-goal") {
    return [...previous, event]
  }
  return kind === "chat" || kind === "event-list" ? [...previous.slice(-29), event] : [event]
}
