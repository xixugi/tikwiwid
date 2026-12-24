import { appEventSchema, type AppEvent } from "@tikwiwid/shared"

const defaultServerUrl = "http://127.0.0.1:3000"

export function serverBaseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || defaultServerUrl
}

export async function fetchEvents(limit = 50, signal?: AbortSignal): Promise<AppEvent[]> {
  const response = await fetch(`${serverBaseUrl()}/api/events?limit=${limit}`, { signal })
  if (!response.ok) throw new Error("Riwayat event gagal dimuat")

  let data: unknown
  try {
    data = await response.json()
  } catch {
    throw new Error("Respons riwayat event tidak valid")
  }

  if (!data || typeof data !== "object" || !("events" in data) || !Array.isArray(data.events)) {
    throw new Error("Respons riwayat event tidak valid")
  }

  const events: AppEvent[] = []
  for (const event of data.events) {
    const parsed = appEventSchema.safeParse(event)
    if (!parsed.success) throw new Error("Respons riwayat event tidak valid")
    events.push(parsed.data)
  }

  return events
}

export function parseEventPacket(input: unknown): AppEvent | null {
  let packet: unknown = input
  if (typeof input === "string") {
    try {
      packet = JSON.parse(input)
    } catch {
      return null
    }
  }

  if (!packet || typeof packet !== "object" || !("type" in packet) || !("event" in packet)) {
    return null
  }
  if (packet.type !== "event") return null

  const event = appEventSchema.safeParse(packet.event)
  return event.success ? event.data : null
}

export function dashboardWebSocketUrl(baseUrl = serverBaseUrl()): string {
  const url = new URL(baseUrl)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  url.pathname = `${url.pathname.replace(/\/+$/, "")}/ws`
  url.search = "?channel=dashboard"
  url.hash = ""
  return url.toString()
}

export function appendEvent(events: AppEvent[], event: AppEvent): AppEvent[] {
  return [...events.filter((current) => current.id !== event.id), event].slice(-50)
}

export function eventLabel(event: AppEvent): string {
  if (event.type === "chat") return event.message
  if (event.type === "gift") return `${event.gift.name} ×${event.count}`
  if (event.type === "donation") return `${event.donorName} — Rp${event.amount.toLocaleString("id-ID")}`
  if (event.type === "viewer_count") return `${event.count.toLocaleString("id-ID")} penonton`
  if (event.type === "like") return `${event.count.toLocaleString("id-ID")} like`
  if (event.type === "follow") return "Mengikuti live"
  if (event.type === "share") return "Membagikan live"
  if (event.type === "join") return "Bergabung ke live"
  return event.status === "live" ? "Live dimulai" : "Live berakhir"
}
