import { expect, it } from "vitest"
import { normalizeTikTok } from "../../connectors/tiktok-normalize"

const sender = {
  userId: "10",
  uniqueId: "pengirim",
  nickname: "Ayu",
  msgId: "9837692123456789000",
}
const gift = {
  ...sender,
  giftId: 1,
  giftName: "Rose",
  diamondCount: 2,
  giftType: 1,
  repeatCount: 3,
  groupId: "71",
}

it("normalizes a chat without copying unrelated SDK data", () => {
  const chat = normalizeTikTok(
    "chat",
    { ...sender, comment: "Halo", privateField: "skip" },
    "room",
  )
  expect(chat?.event).toMatchObject({
    source: "tiktok",
    type: "chat",
    message: "Halo",
    user: { id: "10", username: "pengirim", nickname: "Ayu" },
  })
  expect(JSON.stringify(chat)).not.toContain("skip")
})
it("only accepts the final streak and identifies repeat finals by group", () => {
  for (const repeatEnd of [false, undefined, 0, "true"])
    expect(normalizeTikTok("gift", { ...gift, repeatEnd }, "room")).toBeNull()
  const last = normalizeTikTok("gift", { ...gift, repeatEnd: true }, "room")
  expect(last?.event).toMatchObject({
    type: "gift",
    gift: { id: 1, name: "Rose", diamondValue: 2 },
    count: 3,
  })
  expect(
    normalizeTikTok("gift", { ...gift, repeatEnd: true, msgId: "12" }, "room")
      ?.key,
  ).toBe(last?.key)
  expect(
    normalizeTikTok("gift", { ...gift, repeatEnd: true }, "another")?.key,
  ).not.toBe(last?.key)
  expect(
    normalizeTikTok(
      "gift",
      { ...gift, giftType: 0, repeatEnd: false, repeatCount: 1 },
      "room",
    )?.event,
  ).toMatchObject({ count: 1 })
})
it("rejects invalid input and accepts zero viewers", () => {
  expect(
    normalizeTikTok("roomUser", { viewerCount: 0 }, "room")?.event,
  ).toMatchObject({ type: "viewer_count", count: 0 })
  expect(normalizeTikTok("roomUser", { viewerCount: -1 }, "room")).toBeNull()
  expect(
    normalizeTikTok("chat", { ...sender, comment: " " }, "room"),
  ).toBeNull()
  expect(
    normalizeTikTok(
      "chat",
      { ...sender, msgId: undefined, comment: "ok" },
      "room",
    ),
  ).toBeNull()
  expect(
    normalizeTikTok(
      "gift",
      { ...gift, repeatEnd: true, repeatCount: 0 },
      "room",
    ),
  ).toBeNull()
})

it("accepts flattened frames produced by the installed SDK decoder", async () => {
  const { createRequire } = await import("node:module")
  const load = createRequire(import.meta.url)
  const { webcastProtobuf } = load("tiktok-live-connector")
  const { simplifyObject } = load(
    "tiktok-live-connector/dist/lib/webcastDataConverter",
  )
  const decode = (name: string, extra: object) => {
    const type = "Webcast" + name + "Message"
    const bytes = webcastProtobuf.serializeMessage(type, {
      event: { msgId: 123 },
      user: { userId: 23, nickname: "Sender", uniqueId: "viewer" },
      ...extra,
    })
    return simplifyObject(webcastProtobuf.deserializeMessage(type, bytes))
  }
  expect(
    normalizeTikTok("chat", decode("Chat", { comment: "Halo" }), "a")?.event,
  ).toMatchObject({ type: "chat", message: "Halo" })
  expect(
    normalizeTikTok(
      "gift",
      decode("Gift", {
        giftId: 1,
        giftDetails: { giftName: "Rose", giftType: 1, diamondCount: 2 },
        repeatCount: 4,
        repeatEnd: 1,
        groupId: 22,
      }),
      "a",
    )?.event,
  ).toMatchObject({ type: "gift", count: 4, gift: { diamondValue: 2 } })
  const ordinary = decode("Gift", {
    giftId: 2,
    repeatCount: 1,
    giftDetails: { giftName: "Star", diamondCount: 1 },
  })
  expect(normalizeTikTok("gift", ordinary, "a")?.event).toMatchObject({
    type: "gift",
    count: 1,
  })
  expect(
    normalizeTikTok("gift", { ...ordinary, gift: undefined }, "a"),
  ).toBeNull()
  expect(normalizeTikTok("gift", { ...ordinary, giftType: 1 }, "a")).toBeNull()
  expect(
    normalizeTikTok("roomUser", decode("RoomUserSeq", { viewerCount: 19 }), "a")
      ?.event,
  ).toMatchObject({ type: "viewer_count", count: 19 })
})
