import type { AppEvent } from "@tikwiwid/shared"

export async function fetchEvents(limit = 50): Promise<AppEvent[]> {
  const response = await fetch(`/api/events?limit=${limit}`)
  if (!response.ok) throw new Error("Riwayat event gagal dimuat")
  const data = await response.json() as { events: AppEvent[] }
  return data.events
}

export function eventLabel(event: AppEvent): string {
  if (event.type === "chat") return event.message
  if (event.type === "gift") return `${event.gift.name} ×${event.count}`
  if (event.type === "donation") return `${event.donorName} — Rp${event.amount.toLocaleString("id-ID")}`
  if (event.type === "viewer_count") return `${event.count.toLocaleString("id-ID")} penonton`
  if (event.type === "follow") return "Mulai mengikuti"
  return "Mulai berlangganan"
}
