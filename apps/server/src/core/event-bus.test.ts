import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { AppEvent } from "@tikwiwid/shared"
import { TypedEventBus } from "./event-bus"

function chatEvent(): AppEvent {
  return {
    id: randomUUID(),
    source: "simulator",
    type: "chat",
    timestamp: Date.now(),
    message: "Halo dari simulator",
  }
}

describe("TypedEventBus", () => {
  it("mengirim event persis satu kali ke setiap subscriber", async () => {
    const bus = new TypedEventBus()
    const received: AppEvent[] = []
    bus.subscribe((event) => {
      received.push(event)
    })
    const event = chatEvent()

    await bus.publish(event)

    expect(received).toEqual([event])
  })

  it("berhenti mengirim setelah unsubscribe", async () => {
    const bus = new TypedEventBus()
    let count = 0
    const unsubscribe = bus.subscribe(() => {
      count += 1
    })
    unsubscribe()

    await bus.publish(chatEvent())

    expect(count).toBe(0)
  })

  it("mengabaikan event dengan ID yang sudah diproses", async () => {
    const bus = new TypedEventBus()
    let count = 0
    bus.subscribe(() => {
      count += 1
    })
    const event = chatEvent()

    expect(await bus.publish(event)).toBe(true)
    expect(await bus.publish(event)).toBe(false)
    expect(count).toBe(1)
  })
})

it("counts active subscriptions", () => {
  const bus = new TypedEventBus()
  expect(bus.getSubscriberCount()).toBe(0)
  const stop = bus.subscribe(() => {})
  expect(bus.getSubscriberCount()).toBe(1)
  stop()
  expect(bus.getSubscriberCount()).toBe(0)
})
