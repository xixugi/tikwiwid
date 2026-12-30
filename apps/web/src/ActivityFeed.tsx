import { useState } from "react"
import type { AppEvent } from "@tikwiwid/shared"
import { eventLabel } from "./lib/events"

export function ActivityFeed({
  events,
  connected,
  chat = false,
}: {
  events: AppEvent[]
  connected: boolean
  chat?: boolean
}) {
  const [search, setSearch] = useState("")
  const [platform, setPlatform] = useState("")
  const filtered = events.filter(
    (e) =>
      e.source !== "simulator" &&
      (!chat || e.type === "chat") &&
      (!platform || e.source === platform) &&
      [e.user?.nickname, e.user?.username, eventLabel(e)]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <section className="activity-feed">
      <header>
        <span>{connected ? "Dashboard connected" : "Reconnecting…"}</span>
        <select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          <option value="">All platforms</option>
          {Array.from(new Set(events.map((e) => e.source))).map((source) => (
            <option key={source}>{source}</option>
          ))}
        </select>
      </header>
      <input
        type="search"
        placeholder="Filter by user or message"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {!filtered.length && (
        <p>
          {search || platform
            ? "No matching messages"
            : "Waiting for live events from connected platforms."}
        </p>
      )}
      {filtered
        .slice(-100)
        .reverse()
        .map((e) => (
          <article key={e.source + ":" + e.id}>
            <small>
              {new Date(e.timestamp).toLocaleTimeString()} · {e.source} · {e.type}
            </small>
            <div>
              <b>{e.user?.nickname || e.user?.username}</b> {eventLabel(e)}
            </div>
          </article>
        ))}
    </section>
  )
}
