import { Link2, LoaderCircle, Plug, RefreshCw, Unplug } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import {
  connectTikTok,
  disconnectTikTok,
  fetchTikTokStatus,
  type ConnectionStatus,
} from "@/lib/connections"

const initialStatus: ConnectionStatus = {
  state: "disconnected",
  username: null,
  error: null,
  nextRetryAt: null,
  connectedAt: null,
}

const stateLabels: Record<ConnectionStatus["state"], string> = {
  disconnected: "Belum terhubung",
  connecting: "Sedang menghubungkan",
  connected: "Terhubung",
  reconnecting: "Mencoba kembali",
}

export function ConnectionsPage() {
  const [status, setStatus] = useState(initialStatus)
  const [username, setUsername] = useState("")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  const refresh = useCallback(async (showError = true) => {
    try {
      const next = await fetchTikTokStatus()
      setStatus(next)
      setError("")
      setUsername((current) => current || next.username || "")
    } catch (requestError) {
      if (showError) {
        setError(requestError instanceof Error ? requestError.message : "Status TikTok gagal dimuat")
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const initial = window.setTimeout(() => void refresh(), 0)
    const timer = window.setInterval(() => void refresh(false), 2000)
    return () => {
      window.clearTimeout(initial)
      window.clearInterval(timer)
    }
  }, [refresh])

  const connect = async () => {
    setBusy(true)
    setError("")
    try {
      setStatus(await connectTikTok(username))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Koneksi TikTok gagal")
    } finally {
      setBusy(false)
    }
  }

  const disconnect = async () => {
    setBusy(true)
    setError("")
    try {
      setStatus(await disconnectTikTok())
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Putus koneksi TikTok gagal",
      )
    } finally {
      setBusy(false)
    }
  }

  const connected = status.state === "connected"
  const active = status.state === "connecting" || status.state === "reconnecting"

  return (
    <section className="page-stack" aria-labelledby="connections-title">
      <article className="panel connection-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Sumber event</p>
            <h2 id="connections-title">TikTok LIVE</h2>
          </div>
          <span className={`connection-state ${status.state}`}>
            {loading ? "Memuat status" : stateLabels[status.state]}
          </span>
        </div>

        <div className="connection-identity">
          <div className="connection-logo" aria-hidden="true">
            <Link2 size={22} />
          </div>
          <div>
            <h3>Hubungkan akun siaran</h3>
            <p>Masukkan username tanpa @. Akun harus sedang live untuk tersambung.</p>
          </div>
        </div>

        <form
          className="connection-form"
          onSubmit={(event) => {
            event.preventDefault()
            void connect()
          }}
        >
          <label htmlFor="tiktok-username">Username TikTok</label>
          <div className="input-action-row">
            <div className="prefixed-input">
              <span>@</span>
              <input
                id="tiktok-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="username"
                autoComplete="off"
                disabled={busy}
                required
              />
            </div>
            <button className="primary-button" type="submit" disabled={busy || active || connected}>
              {busy || active ? <LoaderCircle className="spin-icon" size={16} /> : <Plug size={16} />}
              Hubungkan
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void disconnect()}
              disabled={busy || (!connected && !active)}
            >
              <Unplug size={16} />
              Putuskan
            </button>
          </div>
        </form>

        {error || status.error ? (
          <p className="inline-error" role="alert">
            {error || status.error}
          </p>
        ) : null}

        <div className="connection-meta">
          <div>
            <span>Status</span>
            <strong>{stateLabels[status.state]}</strong>
          </div>
          <div>
            <span>Terhubung sejak</span>
            <strong>
              {status.connectedAt
                ? new Date(status.connectedAt).toLocaleTimeString("id-ID")
                : "Belum ada"}
            </strong>
          </div>
          <div>
            <span>Percobaan berikutnya</span>
            <strong>
              {status.nextRetryAt
                ? new Date(status.nextRetryAt).toLocaleTimeString("id-ID")
                : "Tidak dijadwalkan"}
            </strong>
          </div>
        </div>

        <button
          className="ghost-button"
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw size={15} />
          Muat ulang status
        </button>
      </article>
    </section>
  )
}
