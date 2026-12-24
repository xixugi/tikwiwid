import { afterEach, describe, expect, it, vi } from "vitest"
import type { AppEvent } from "@tikwiwid/shared"
import { connectTikTok, fetchTikTokStatus } from "./connections"
import { publishSimulatorEvent } from "./simulator"

afterEach(() => vi.unstubAllGlobals())

describe("phase 2 API client", () => {
  it("membaca status koneksi tervalidasi", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            status: {
              state: "connected",
              username: "creator",
              error: null,
              nextRetryAt: null,
              connectedAt: 123,
            },
          }),
          { status: 200 },
        ),
      ),
    )

    await expect(fetchTikTokStatus()).resolves.toMatchObject({
      state: "connected",
      username: "creator",
    })
  })

  it("memakai pesan error server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ error: "Username TikTok tidak valid" }), { status: 400 }),
      ),
    )

    await expect(connectTikTok("")).rejects.toThrow("Username TikTok tidak valid")
  })

  it("mengirim event simulator melalui endpoint server", async () => {
    const event: AppEvent = {
      id: "550e8400-e29b-41d4-a716-446655440000",
      source: "simulator",
      type: "join",
      timestamp: Date.now(),
    }
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ event }), { status: 201 }),
    )
    vi.stubGlobal("fetch", fetchMock)

    await expect(publishSimulatorEvent(event)).resolves.toEqual(event)
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/simulator/events"),
      expect.objectContaining({ method: "POST", body: JSON.stringify(event) }),
    )
  })

  it("menolak respons bukan JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("server down", { status: 503 })),
    )

    await expect(fetchTikTokStatus()).rejects.toThrow("Status TikTok tidak tersedia")
  })
})
