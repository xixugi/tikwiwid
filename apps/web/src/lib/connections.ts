import { z } from "zod"
import { readApiResponse } from "@/lib/api"
import { serverBaseUrl } from "@/lib/events"

export const connectionStatusSchema = z.object({
  state: z.enum(["disconnected", "connecting", "connected", "reconnecting"]),
  username: z.string().nullable(),
  error: z.string().nullable(),
  nextRetryAt: z.number().nullable(),
  connectedAt: z.number().nullable(),
})

export type ConnectionStatus = z.infer<typeof connectionStatusSchema>

const statusResponseSchema = z.object({ status: connectionStatusSchema })

export async function fetchTikTokStatus(): Promise<ConnectionStatus> {
  const response = await fetch(`${serverBaseUrl()}/api/connections/tiktok`)
  const data = await readApiResponse(response, statusResponseSchema, "Status TikTok tidak tersedia")
  return data.status
}

export async function connectTikTok(username: string): Promise<ConnectionStatus> {
  const response = await fetch(`${serverBaseUrl()}/api/connections/tiktok/connect`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username }),
  })
  const data = await readApiResponse(response, statusResponseSchema, "Koneksi TikTok gagal")
  return data.status
}

export async function disconnectTikTok(): Promise<ConnectionStatus> {
  const response = await fetch(`${serverBaseUrl()}/api/connections/tiktok/disconnect`, {
    method: "POST",
  })
  const data = await readApiResponse(response, statusResponseSchema, "Putus koneksi TikTok gagal")
  return data.status
}
