import type { AppEvent } from "@tikwiwid/shared"
import { FlaskConical, Send } from "lucide-react"
import { useState } from "react"
import { eventLabel } from "@/lib/events"
import { publishSimulatorEvent } from "@/lib/simulator"

type SimulatorType =
  | "chat"
  | "gift"
  | "follow"
  | "share"
  | "join"
  | "like"
  | "viewer_count"
  | "stream_status"

const eventTypes: Array<{ value: SimulatorType; label: string }> = [
  { value: "chat", label: "Chat" },
  { value: "gift", label: "Gift" },
  { value: "follow", label: "Follow" },
  { value: "share", label: "Share" },
  { value: "join", label: "Bergabung" },
  { value: "like", label: "Like" },
  { value: "viewer_count", label: "Jumlah penonton" },
  { value: "stream_status", label: "Status live" },
]

export function SimulatorPage() {
  const [type, setType] = useState<SimulatorType>("chat")
  const [nickname, setNickname] = useState("Penonton Demo")
  const [username, setUsername] = useState("penonton_demo")
  const [message, setMessage] = useState("Halo dari Simulator!")
  const [giftName, setGiftName] = useState("Rose")
  const [giftCount, setGiftCount] = useState(5)
  const [diamonds, setDiamonds] = useState(1)
  const [count, setCount] = useState(25)
  const [streamStatus, setStreamStatus] = useState<"live" | "ended">("live")
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState("")
  const [error, setError] = useState("")

  const submit = async () => {
    setBusy(true)
    setResult("")
    setError("")

    try {
      const event = createEvent()
      const published = await publishSimulatorEvent(event)
      setResult(`Terkirim: ${eventLabel(published)}`)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Event gagal dikirim")
    } finally {
      setBusy(false)
    }
  }

  const createEvent = (): AppEvent => {
    const base = {
      id: crypto.randomUUID(),
      source: "simulator" as const,
      timestamp: Date.now(),
      user:
        type === "viewer_count" || type === "stream_status"
          ? undefined
          : {
              id: username || "simulator-user",
              username: username || "simulator_user",
              nickname: nickname || "Penonton Demo",
            },
    }

    if (type === "chat") return { ...base, type, message }
    if (type === "gift") {
      return {
        ...base,
        type,
        gift: { id: 5655, name: giftName, diamondValue: diamonds },
        count: giftCount,
      }
    }
    if (type === "like" || type === "viewer_count") return { ...base, type, count }
    if (type === "stream_status") return { ...base, type, status: streamStatus }
    return { ...base, type }
  }

  return (
    <section className="page-stack" aria-labelledby="simulator-title">
      <article className="panel simulator-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Pengujian lokal</p>
            <h2 id="simulator-title">Kirim event palsu</h2>
          </div>
          <FlaskConical size={18} />
        </div>

        <p className="simulator-intro">
          Event dikirim melalui server, disimpan ke riwayat, lalu muncul di Overview secara
          realtime.
        </p>

        <form
          className="simulator-form"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="simulator-field simulator-field-wide">
            <label htmlFor="simulator-type">Jenis event</label>
            <select
              id="simulator-type"
              value={type}
              onChange={(event) => setType(event.target.value as SimulatorType)}
            >
              {eventTypes.map((eventType) => (
                <option key={eventType.value} value={eventType.value}>
                  {eventType.label}
                </option>
              ))}
            </select>
          </div>

          {type !== "viewer_count" && type !== "stream_status" ? (
            <>
              <div className="simulator-field">
                <label htmlFor="simulator-nickname">Nama tampilan</label>
                <input
                  id="simulator-nickname"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                />
              </div>
              <div className="simulator-field">
                <label htmlFor="simulator-username">Username</label>
                <input
                  id="simulator-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />
              </div>
            </>
          ) : null}

          {type === "chat" ? (
            <div className="simulator-field simulator-field-wide">
              <label htmlFor="simulator-message">Pesan</label>
              <textarea
                id="simulator-message"
                rows={3}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
              />
            </div>
          ) : null}

          {type === "gift" ? (
            <>
              <div className="simulator-field">
                <label htmlFor="simulator-gift-name">Nama gift</label>
                <input
                  id="simulator-gift-name"
                  value={giftName}
                  onChange={(event) => setGiftName(event.target.value)}
                />
              </div>
              <div className="simulator-field">
                <label htmlFor="simulator-gift-count">Jumlah</label>
                <input
                  id="simulator-gift-count"
                  type="number"
                  min={1}
                  value={giftCount}
                  onChange={(event) => setGiftCount(Number(event.target.value))}
                />
              </div>
              <div className="simulator-field">
                <label htmlFor="simulator-diamonds">Diamond per gift</label>
                <input
                  id="simulator-diamonds"
                  type="number"
                  min={0}
                  value={diamonds}
                  onChange={(event) => setDiamonds(Number(event.target.value))}
                />
              </div>
            </>
          ) : null}

          {type === "like" || type === "viewer_count" ? (
            <div className="simulator-field">
              <label htmlFor="simulator-count">
                {type === "like" ? "Jumlah like" : "Jumlah penonton"}
              </label>
              <input
                id="simulator-count"
                type="number"
                min={type === "like" ? 1 : 0}
                value={count}
                onChange={(event) => setCount(Number(event.target.value))}
              />
            </div>
          ) : null}

          {type === "stream_status" ? (
            <div className="simulator-field">
              <label htmlFor="simulator-stream-status">Status live</label>
              <select
                id="simulator-stream-status"
                value={streamStatus}
                onChange={(event) => setStreamStatus(event.target.value as "live" | "ended")}
              >
                <option value="live">Mulai live</option>
                <option value="ended">Akhiri live</option>
              </select>
            </div>
          ) : null}

          <div className="simulator-actions simulator-field-wide">
            <button className="primary-button" type="submit" disabled={busy}>
              <Send size={16} />
              {busy ? "Mengirim..." : "Kirim event"}
            </button>
            {result ? (
              <p className="inline-success" role="status">
                {result}
              </p>
            ) : null}
            {error ? (
              <p className="inline-error" role="alert">
                {error}
              </p>
            ) : null}
          </div>
        </form>
      </article>
    </section>
  )
}
