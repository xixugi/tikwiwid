import { describe, expect, it } from "vitest"
import { normalizeTikTokEvent } from "./normalizer"

const user = {
  id: "123",
  displayId: "penonton",
  nickname: "Penonton",
  avatarThumb: { urlList: ["https://example.test/avatar.png"] },
}

describe("normalizeTikTokEvent", () => {
  it("menerjemahkan chat, sosial, like, member, viewer, dan stream end", () => {
    expect(normalizeTikTokEvent("chat", { user, content: "Halo" }, 100)).toMatchObject({
      source: "tiktok",
      type: "chat",
      message: "Halo",
      timestamp: 100,
    })
    expect(normalizeTikTokEvent("follow", { user }, 100)).toMatchObject({ type: "follow" })
    expect(normalizeTikTokEvent("share", { user }, 100)).toMatchObject({ type: "share" })
    expect(normalizeTikTokEvent("member", { user }, 100)).toMatchObject({ type: "join" })
    expect(normalizeTikTokEvent("like", { user, count: 5 }, 100)).toMatchObject({
      type: "like",
      count: 5,
    })
    expect(normalizeTikTokEvent("roomUser", { total: "42" }, 100)).toMatchObject({
      type: "viewer_count",
      count: 42,
    })
    expect(normalizeTikTokEvent("streamEnd", { action: 1 }, 100)).toMatchObject({
      type: "stream_status",
      status: "ended",
    })
  })

  it("mengabaikan streak gift sebelum selesai", () => {
    expect(
      normalizeTikTokEvent("gift", {
        user,
        giftId: "5655",
        repeatCount: 2,
        repeatEnd: 0,
        gift: { name: "Rose", diamondCount: 1, type: 1 },
      }),
    ).toBeNull()
  })

  it("menerbitkan total gift saat streak selesai", () => {
    const payload = {
        common: { msgId: "gift-message-1" },
        user,
        giftId: "5655",
        repeatCount: 7,
        repeatEnd: 1,
        gift: { name: "Rose", diamondCount: 1, type: 1 },
      }
    const first = normalizeTikTokEvent("gift", payload)
    const second = normalizeTikTokEvent("gift", payload)

    expect(first).toMatchObject({
      type: "gift",
      count: 7,
      gift: { id: 5655, name: "Rose", diamondValue: 1 },
    })
    expect(second?.id).toBe(first?.id)
  })

  it("menerbitkan gift non-streakable langsung", () => {
    expect(
      normalizeTikTokEvent("gift", {
        user,
        giftId: "6060",
        repeatCount: 1,
        repeatEnd: 0,
        gift: { name: "TikTok", diamondCount: 1, type: 0 },
      }),
    ).toMatchObject({ type: "gift", count: 1 })
  })

  it("menolak payload event yang tidak valid", () => {
    expect(() => normalizeTikTokEvent("chat", { user, content: 42 })).toThrow(
      "Payload TikTok chat tidak valid",
    )
  })
})
