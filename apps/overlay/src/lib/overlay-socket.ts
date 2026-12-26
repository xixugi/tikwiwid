import { overlayPacketSchema, type OverlayPacket } from "@tikwiwid/shared"

export function parseOverlayPacket(payload: unknown): OverlayPacket | null {
  if (typeof payload !== "string") return null

  try {
    const parsed = overlayPacketSchema.safeParse(JSON.parse(payload))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function overlayWebSocketUrl(
  token: string,
  baseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000",
): string {
  const url = new URL(baseUrl)
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:"
  url.pathname = "/ws"
  url.search = `channel=overlay&token=${encodeURIComponent(token)}`
  return url.toString()
}
