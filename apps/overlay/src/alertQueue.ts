import type { AppEvent } from "@tikwiwid/shared"

// Per-layer serial playback. Equal priorities keep their arrival order.
const priority = (event: AppEvent) => (event.type === "donation" ? 3 : event.type === "gift" ? 2 : 1)
export function alertQueue() {
  type Task = { event: AppEvent; ms: number; start: (event: AppEvent) => void }
  const pending: Task[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  function next() {
    timer = undefined
    const task = pending.shift()
    if (!task) return
    timer = setTimeout(next, task.ms)
    task.start({ ...task.event, timestamp: Date.now() })
  }
  return {
    add(event: AppEvent, ms: number, start: Task["start"]) {
      if (event.source === "simulator") return
      pending.push({ event, ms, start })
      pending.sort((a, b) => priority(b.event) - priority(a.event))
      if (pending.length > 100) pending.pop()
      if (timer === undefined) next()
    },
    clear() {
      clearTimeout(timer)
      timer = undefined
      pending.length = 0
    },
  }
}
