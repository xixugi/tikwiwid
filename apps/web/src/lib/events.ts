import type { AppEvent } from "@tikwiwid/shared"

const serverUrl = "http://127.0.0.1:3000"

export async function fetchEvents(limit = 50): Promise<AppEvent[]> {
  const response = await fetch(`${serverUrl}/api/events?limit=${limit}`)
  if (!response.ok) throw new Error("Riwayat event gagal dimuat")
  const data = await response.json() as { events: AppEvent[] }
  return data.events
}

export function eventLabel(event: AppEvent): string {
  if (event.type === "chat") return event.message
  if (event.type === "gift") return `${event.gift.name} ×${event.count}`
  if (event.type === "donation") return `${event.donorName} — Rp${event.amount.toLocaleString("id-ID")}`
  return `${event.count.toLocaleString("id-ID")} penonton`
}
