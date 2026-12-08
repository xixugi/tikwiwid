import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import { appEventSchema } from "@tikwiwid/shared"

describe("appEventSchema", () => {
  it("menerima event chat valid", () => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: 1700000000000,
      message: "Halo",
    })
    expect(result.success).toBe(true)
  })

  it("menolak message yang bukan string", () => {
    const result = appEventSchema.safeParse({
      id: randomUUID(),
      source: "simulator",
      type: "chat",
      timestamp: 1700000000000,
      message: 123,
    })
    expect(result.success).toBe(false)
  })
})
