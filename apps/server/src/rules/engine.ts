import { type AppEvent, type Rule, type RuleAction } from "@tikwiwid/shared"

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const finish = () => {
      clearTimeout(timer)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    const timer = setTimeout(finish, ms)
    signal.addEventListener("abort", finish, { once: true })
  })
}

function matches(t: Rule["trigger"], e: AppEvent) {
  switch (t.type) {
    case "chat":
      return (
        e.type === "chat" &&
        (!t.contains ||
          e.message.toLowerCase().includes(t.contains.toLowerCase()))
      )
    case "command":
      return (
        e.type === "chat" &&
        e.message.trim().split(/\s+/, 1)[0].toLowerCase() ===
          t.command.toLowerCase()
      )
    case "gift":
      return (
        e.type === "gift" &&
        (!t.giftName ||
          e.gift.name.toLowerCase() === t.giftName.toLowerCase()) &&
        e.count >= (t.minCount ?? 0) &&
        e.gift.diamondValue >= (t.minDiamonds ?? 0)
      )
    case "donation":
      return e.type === "donation" && e.amount >= (t.minAmount ?? 0)
    case "viewer_count":
      return e.type === "viewer_count" && e.count >= (t.minViewers ?? 0)
  }
}

export function previewRule(rule: Rule, event: AppEvent) {
  const matched = matches(rule.trigger, event)
  const vars: Record<string, string> = {
    name:
      event.type === "donation"
        ? event.donorName
        : event.user?.nickname || event.user?.username || "Penonton",
    message: "message" in event ? (event.message ?? "") : "",
    amount: event.type === "donation" ? String(event.amount) : "",
    gift: event.type === "gift" ? event.gift.name : "",
    count: "count" in event ? String(event.count) : "",
  }
  const actions: RuleAction[] = matched
    ? rule.actions.map((a) => {
        if (a.type !== "alert" && a.type !== "setText") return a
        const text = a.text
          .replace(/\{(name|message|amount|gift|count)\}/g, (_, key) =>
            vars[key].slice(0, 4096),
          )
          .replaceAll("\0", "")
          .slice(0, a.type === "alert" ? 500 : 4096)
        return { ...a, text: text.trim() ? text : "—" }
      })
    : []
  return { matched, actions }
}

type Job = { rule: Rule; actions: RuleAction[] }
type Execute = (
  action: Exclude<RuleAction, { type: "delay" }>,
  rule: Rule,
) => void | Promise<void>
type Cooldowns = { until: number; users: Map<string, number> }
export class RuleEngine {
  private rules: Rule[] = []
  private queue: Job[] = []
  private running?: { job: Job; abort: AbortController }
  private cooldowns = new Map<string, Cooldowns>()
  private stopped = false
  private lastError?: string
  private skipped = 0
  constructor(private execute: Execute) {}
  get status() {
    return {
      running: this.running?.job.rule.id ?? null,
      queued: this.queue.length,
      skipped: this.skipped,
      lastError: this.lastError,
    }
  }
  replace(next: Rule[]) {
    const previous = new Map(this.rules.map((r) => [r.id, r]))
    this.rules = next
      .map((r) => {
        const old = previous.get(r.id)
        return old && JSON.stringify(old) === JSON.stringify(r) ? old : r
      })
      .sort((a, b) => b.priority - a.priority)
    const retained = new Set(this.rules)
    this.queue = this.queue.filter((job) => retained.has(job.rule))
    for (const old of previous.values())
      if (!retained.has(old)) this.cooldowns.delete(old.id)
    if (this.running && !retained.has(this.running.job.rule))
      this.running.abort.abort()
  }
  accept(event: AppEvent) {
    if (this.stopped || event.source === "simulator") return
    const now = Date.now()
    const user =
      event.user?.id ||
      (event.type === "donation" ? event.donorName.trim().toLowerCase() : "")
    const identity = JSON.stringify([event.source, user])
    for (const rule of this.rules) {
      if (!rule.enabled || !matches(rule.trigger, event)) continue
      const state = this.cooldowns.get(rule.id) ?? {
        until: 0,
        users: new Map<string, number>(),
      }
      if (now < state.until || now < (state.users.get(identity) ?? 0)) continue
      if (
        (rule.mode === "skip" && (this.running || this.queue.length)) ||
        this.queue.length >= 100
      ) {
        this.skipped++
        continue
      }
      if (rule.userCooldownMs) {
        if (state.users.size >= 10000) {
          for (const [key, expiry] of state.users)
            if (expiry <= now) state.users.delete(key)
          if (state.users.size >= 10000) {
            this.skipped++
            continue
          }
        }
        state.users.set(identity, now + rule.userCooldownMs)
      }
      state.until = now + rule.cooldownMs
      this.cooldowns.set(rule.id, state)
      this.queue.push({ rule, actions: previewRule(rule, event).actions })
    }
    this.queue.sort((a, b) => b.rule.priority - a.rule.priority)
    if (!this.running) void this.drain()
  }
  private async drain() {
    while (this.queue.length && !this.stopped) {
      const job = this.queue.shift()!
      const abort = new AbortController()
      this.running = { job, abort }
      try {
        for (const action of job.actions) {
          if (abort.signal.aborted) break
          if (action.type !== "delay") await this.execute(action, job.rule)
          const ms =
            action.type === "delay"
              ? action.ms
              : action.type === "alert"
                ? action.durationMs
                : 0
          if (ms) await wait(ms, abort.signal)
        }
      } catch {
        if (!abort.signal.aborted) this.lastError = job.rule.id
      } finally {
        this.running = undefined
      }
    }
  }
  stop() {
    this.stopped = true
    this.queue = []
    this.running?.abort.abort()
  }
}
