import { it, expect, vi, afterEach } from "vitest"
import { ruleSchema, type AppEvent, type Rule } from "@tikwiwid/shared"
import { RuleEngine, previewRule } from "./engine"

const gift: AppEvent = {
  id: crypto.randomUUID(),
  source: "tiktok",
  timestamp: 10,
  type: "gift",
  gift: { name: "Rose", diamondValue: 2, id: 1 },
  count: 5,
  user: { id: "u1", nickname: "Ayu", username: "ayu" },
}
const rule = (id: string, overrides: Partial<Rule> = {}): Rule => ({
  id,
  name: id,
  enabled: true,
  trigger: { type: "gift", giftName: "rose", minCount: 5, minDiamonds: 2 },
  actions: [{ type: "alert", text: "{name} ×{count}", durationMs: 500 }],
  priority: 0,
  mode: "queue",
  cooldownMs: 0,
  userCooldownMs: 0,
  ...overrides,
})
afterEach(() => {
  vi.useRealTimers()
})
it("rejects unknown fields, delays without effects and automated hotkeys", () => {
  expect(ruleSchema.safeParse(rule("r")).success).toBe(true)
  for (const invalid of [
    { trigger: { type: "chat", minCount: 1 } },
    { actions: [] },
    { actions: [{ type: "delay", ms: 2 }] },
    {
      actions: [
        { type: "triggerHotkey", hotkeyName: "Start", confirmed: true },
      ],
    },
    { priority: 0.5 },
    { cooldownMs: -1 },
  ])
    expect(ruleSchema.safeParse({ ...rule("r"), ...invalid }).success).toBe(
      false,
    )
})
it("checks all conditions, exact command boundaries, and resolves templates without recursion", () => {
  const check = (trigger: Rule["trigger"], event: AppEvent) =>
    previewRule(rule("r", { trigger }), event).matched
  expect(previewRule(rule("r"), gift).actions[0]).toMatchObject({
    text: "Ayu ×5",
  })
  expect(check({ type: "gift", minCount: 6 }, gift)).toBe(false)
  expect(check({ type: "gift", minDiamonds: 3 }, gift)).toBe(false)
  expect(check({ type: "gift", giftName: "Star" }, gift)).toBe(false)
  const chat = { ...gift, type: "chat" as const, message: "!Halo dunia" }
  expect(check({ type: "command", command: "!halo" }, chat)).toBe(true)
  expect(check({ type: "command", command: "!hal" }, chat)).toBe(false)
  expect(check({ type: "chat", contains: "DUNIA" }, chat)).toBe(true)
  expect(
    check(
      { type: "donation", minAmount: 2000 },
      {
        ...gift,
        type: "donation",
        donorName: "Adi",
        amount: 1000,
        currency: "IDR",
      },
    ),
  ).toBe(false)
  expect(
    check(
      { type: "viewer_count", minViewers: 8 },
      { ...gift, type: "viewer_count", count: 8 },
    ),
  ).toBe(true)
  expect(
    previewRule(rule("r"), {
      ...gift,
      user: { id: "x", username: "x", nickname: "{count}" },
    }).actions[0],
  ).toMatchObject({ text: "{count} ×5" })
})
it("executes in priority then FIFO order, skips busy work, and waits between actions", async () => {
  vi.useFakeTimers()
  const seen: string[] = []
  const engine = new RuleEngine((action, r) => {
    seen.push(r.id + ":" + action.type)
  })
  const sound = { type: "chime" as const }
  engine.replace([
    rule("a", { actions: [sound] }),
    rule("b", {
      priority: 2,
      actions: [sound, { type: "delay", ms: 100 }, sound],
    }),
    rule("c", { mode: "skip" }),
    rule("d", { enabled: false }),
    rule("e", { actions: [sound] }),
  ])
  engine.accept(gift)
  await vi.advanceTimersByTimeAsync(99)
  expect(seen).toEqual(["b:chime"])
  await vi.advanceTimersByTimeAsync(1)
  expect(seen).toEqual(["b:chime", "b:chime", "a:chime", "e:chime"])
  engine.stop()
})
it("reserves both cooldowns at enqueue time using server time", async () => {
  vi.useFakeTimers()
  const run = vi.fn()
  const engine = new RuleEngine(run)
  engine.replace([
    rule("gift", {
      cooldownMs: 100,
      userCooldownMs: 500,
      actions: [{ type: "chime" }],
    }),
  ])
  const other = { ...gift, user: { id: "u2", username: "b", nickname: "B" } }
  engine.accept(gift)
  engine.accept(other)
  await vi.advanceTimersByTimeAsync(100)
  engine.accept(gift)
  engine.accept(other)
  await vi.advanceTimersByTimeAsync(400)
  engine.accept(gift)
  await vi.advanceTimersByTimeAsync(0)
  expect(run).toHaveBeenCalledTimes(3)
  engine.stop()
})
it("does not execute nonmatches or disabled work and cancels pending steps", async () => {
  vi.useFakeTimers()
  const run = vi.fn()
  const engine = new RuleEngine(run)
  const r = rule("r", {
    actions: [{ type: "delay", ms: 100 }, { type: "chime" }],
  })
  engine.replace([r])
  engine.accept({ ...gift, count: 1 })
  await vi.advanceTimersByTimeAsync(100)
  engine.accept(gift)
  engine.accept(gift)
  engine.replace([{ ...r, enabled: false }])
  await vi.advanceTimersByTimeAsync(300)
  expect(run).not.toHaveBeenCalled()
  engine.stop()
})
