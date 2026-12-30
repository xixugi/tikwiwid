import { describe, expect, it } from "vitest"
import { overlayWebSocketUrl, parseOverlayPacket } from "./overlay-socket"

const eventId = "4f2e8d2f-9f3f-4db4-a2c8-5fcf2c4a7b8d"

describe("parseOverlayPacket", () => {
  it("menerima packet alert valid", () => {
    const packet = {
      type: "overlay.alert",
      command: {
        type: "alert",
        id: eventId,
        event: {
          id: eventId,
          source: "simulator",
          type: "chat",
          timestamp: 1700000000000,
          message: "Halo",
        },
        durationMs: 5000,
      },
    }

    expect(parseOverlayPacket(JSON.stringify(packet))).toEqual(packet)
  })

  it.each(["bukan-json", JSON.stringify({ type: "overlay.alert" }), "123"])(
    "mengembalikan null untuk payload rusak %s",
    (payload) => {
      expect(parseOverlayPacket(payload)).toBeNull()
    },
  )
})

describe("overlayWebSocketUrl", () => {
  it("mengubah base URL HTTP dan mengenkode token", () => {
    expect(overlayWebSocketUrl("token spasi", "http://localhost:3000")).toBe(
      "ws://localhost:3000/ws?channel=overlay&token=token%20spasi",
    )
  })

  it("mendukung base URL HTTPS", () => {
    expect(overlayWebSocketUrl("secret", "https://tikwiwid.local")).toBe(
      "wss://tikwiwid.local/ws?channel=overlay&token=secret",
    )
  })
})
