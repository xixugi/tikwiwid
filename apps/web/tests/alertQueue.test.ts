import { test, expect } from "bun:test"
import { alertQueue } from "../../overlay/src/alertQueue"
import type { AppEvent } from "@tikwiwid/shared"
test("alerts play sequentially by priority, ignore simulator and cancel pending tasks", async () => {
  const queue = alertQueue()
  const ids: string[] = []
  const add = (id: string, type: "follow" | "donation", source = "tiktok") =>
    queue.add({ type, id, source, timestamp: 1 } as AppEvent, 12, (event) => ids.push(event.id))
  add("ignored", "follow", "simulator")
  add("first", "follow")
  add("later", "follow")
  add("high", "donation", "saweria")
  expect(ids).toEqual(["first"])
  await Bun.sleep(55)
  expect(ids).toEqual(["first", "high", "later"])
  add("last", "follow")
  add("canceled", "follow")
  queue.clear()
  await Bun.sleep(25)
  expect(ids.at(-1)).toBe("last")
})
