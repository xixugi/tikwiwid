import {ObsControls} from "./ObsControls"
import { useCallback, useEffect, useRef, useState } from "react"
import {
  Radio,
  MonitorPlay,
  Heart,
  RefreshCw,
  Unplug,
  Plug,
} from "lucide-react"
import { connectionSchemas, type ConnectionView } from "@tikwiwid/shared"

const labels = {
  tiktok: "TikTok LIVE",
  obs: "OBS Studio",
  saweria: "Saweria",
  trakteer: "Trakteer",
  sociabuzz: "SociaBuzz",
  generic: "Webhook generik",
}
const liveReasons = {
  ended: "LIVE berakhir",
  offline: "Mungkin offline",
  unavailable: "Koneksi gagal",
  interrupted: "Koneksi terputus",
}
const states = {
  connected: "Terhubung",
  disconnected: "Terputus",
  connecting: "Menghubungkan…",
  disconnecting: "Memutus…",
  reconnecting: "Menghubungkan ulang…",
  configured: "Secret tersedia",
  unconfigured: "Belum diatur",
  error: "Gagal",
}
export function useConnections() {
  const [items, setItems] = useState<ConnectionView[]>([])
  const [error, setError] = useState(false)
  const sequence = useRef(0)
  const reload = useCallback(async () => {
    const ticket = ++sequence.current
    try {
      const response = await fetch("/api/connections", {
        signal: AbortSignal.timeout(4500),
      })
      if (!response.ok) throw new Error()
      const data = await response.json()
      if (ticket === sequence.current) {
        setItems(data.connections)
        setError(false)
      }
    } catch {
      if (ticket === sequence.current) setError(true)
    }
  }, [])
  useEffect(() => {
    void reload()
    const timer = setInterval(reload, 5000)
    return () => {
      clearInterval(timer)
      sequence.current++
    }
  }, [reload])
  const status = (id: string) => {
    const item = items.find((i) => i.id === id)
    if (error) return "Tidak tersedia"
    if (!items.length) return "Memuat…"
    if (item?.reason && item.state !== "reconnecting")
      return liveReasons[item.reason]
    return item
      ? states[item.state]
      : items.filter((i) => i.state === "configured").length + " dari 4 diatur"
  }
  return { items, error, reload, status }
}
type Data = ReturnType<typeof useConnections>
export function ConnectionsPage({ data }: { data: Data }) {
  return (
    <section className="feature-page connections">
      <div className="feature-heading">
        <div>
          <h2>Sumber & perangkat</h2>
          <p>
            Simpan konfigurasi sebelum menghubungkan. Status diperbarui setiap 5
            detik.
          </p>
        </div>
        <button onClick={data.reload}>
          <RefreshCw size={14} />
          Perbarui
        </button>
      </div>
      {data.error ? (
        <p role="alert">
          Server tidak tersedia. Status terakhir tidak dapat dikonfirmasi.
        </p>
      ) : !data.items.length ? (
        <p>Memuat koneksi…</p>
      ) : null}
      {!data.error && data.items.some(item=>item.id==="obs"&&item.state==="connected") && <ObsControls/>}
      <div className="service-list">
        {data.items.map((item) => (
          <ServiceForm key={item.id} item={item} data={data} />
        ))}
      </div>
    </section>
  )
}
function ServiceForm({ item, data }: { item: ConnectionView; data: Data }) {
  const { id, state } = item
  const [username, setUsername] = useState(item.username ?? "")
  const [host, setHost] = useState(item.host ?? "")
  const [port, setPort] = useState(String(item.port ?? 4455))
  const [secret, setSecret] = useState("")
  const [remove, setRemove] = useState(false)
  const [busy, setBusy] = useState("")
  const [message, setMessage] = useState("")
  const live = id === "obs" || id === "tiktok"
  const retrying = state === "reconnecting"
  const active = state === "connected" || retrying
  const pending =
    !!busy || data.error || ["connecting", "disconnecting"].includes(state)
  const changedEndpoint = host !== item.host || Number(port) !== item.port
  const dirty =
    !!secret ||
    remove ||
    (id === "obs" && changedEndpoint) ||
    (id === "tiktok" && username !== item.username)
  const Icon = id === "obs" ? MonitorPlay : id === "tiktok" ? Radio : Heart
  async function run(action: string) {
    const save = action === "save"
    const fields =
      id === "tiktok"
        ? { username }
        : {
            ...(id === "obs" ? { host, port: Number(port) } : {}),
            secret: remove ? null : secret || undefined,
          }
    const input = connectionSchemas[id].safeParse(fields)
    if (save && !input.success) {
      setMessage(
        id === "tiktok"
          ? "Gunakan 1–24 huruf, angka, titik atau garis bawah."
          : id === "generic"
            ? "Gunakan token 16–256 karakter ASCII tanpa spasi."
            : id === "obs"
              ? "Periksa host, port (1–65535), dan kata sandi."
              : "Secret tidak boleh hanya berisi spasi.",
      )
      return
    }
    setBusy(action)
    setMessage("")
    try {
      const response = await fetch(
        save
          ? "/api/connections/" + id
          : "/api/connectors/" + id + "/" + action,
        save
          ? {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(input.data),
            }
          : { method: "POST" },
      )
      const result = await response.json()
      if (!response.ok) {
        setMessage(result.error || "Permintaan gagal.")
        return
      }
      if (save) {
        setUsername(result.username ?? "")
        setHost(result.host ?? "")
        setPort(String(result.port ?? 4455))
        setSecret("")
        setRemove(false)
        setMessage("Konfigurasi tersimpan.")
      }
    } catch {
      setMessage("Server tidak dapat dijangkau.")
    } finally {
      await data.reload()
      setBusy("")
    }
  }
  return (
    <form
      aria-label={labels[id]}
      className="service"
      onSubmit={(event) => {
        event.preventDefault()
        void run("save")
      }}
      onChange={() => setMessage("")}
    >
      <header>
        <Icon size={18} />
        <h3>{labels[id]}</h3>
        <span data-state={data.error ? "error" : state}>{data.status(id)}</span>
      </header>
      <fieldset disabled={pending || active}>
        {id === "tiktok" ? (
          <>
            <label>
              Username LIVE
              <input
                value={username}
                placeholder="@username"
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <small>Hanya username publik. Tidak perlu kata sandi TikTok.</small>
          </>
        ) : (
          <>
            {id === "obs" ? (
              <div className="obs-fields">
                <label>
                  Host OBS
                  <input
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                  />
                </label>
                <label>
                  Port
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    value={port}
                    onChange={(e) => setPort(e.target.value)}
                  />
                </label>
              </div>
            ) : (
              <>
                <small>
                  {id === "sociabuzz"
                    ? "Relay HMAC eksperimental"
                    : id === "generic"
                      ? "Token · 16–256 karakter tanpa spasi"
                      : "Format terdokumentasi · belum diuji live"}
                </small>
                <code>/webhooks/donations/{id}</code>
                <small>
                  {item.lastDonationAt
                    ? "Terakhir diterima · " +
                      new Date(item.lastDonationAt).toLocaleString("id-ID")
                    : "Belum ada donasi tercatat"}
                </small>
              </>
            )}
            <label>
              {id === "obs"
                ? "Kata sandi OBS"
                : id === "saweria"
                  ? "Streaming key"
                  : id === "sociabuzz"
                    ? "Secret relay HMAC"
                    : "Token webhook"}
              <input
                type="password"
                autoComplete="new-password"
                value={secret}
                disabled={remove}
                placeholder={
                  item.hasSecret
                    ? "Tersimpan · isi untuk mengganti"
                    : id === "obs"
                      ? "Opsional"
                      : "Masukkan secret"
                }
                onChange={(e) => setSecret(e.target.value)}
              />
            </label>
            {item.hasSecret && (
              <label className="clear-secret">
                <input
                  type="checkbox"
                  checked={remove}
                  onChange={(e) => {
                    setRemove(e.target.checked)
                    setSecret("")
                  }}
                />
                Hapus saat disimpan
              </label>
            )}
            {id === "obs" && item.hasSecret && changedEndpoint && !secret && (
              <small>Kata sandi lama akan dihapus saat alamat berubah.</small>
            )}
          </>
        )}
      </fieldset>
      <footer>
        <button className="save" disabled={!dirty || pending || active}>
          Simpan
        </button>
        {live && (
          <>
            <button
              type="button"
              disabled={
                pending ||
                (!active && (dirty || (id === "tiktok" && !item.username)))
              }
              onClick={() => run(active ? "disconnect" : "connect")}
            >
              {active ? <Unplug size={14} /> : <Plug size={14} />}
              {retrying ? "Batalkan" : active ? "Putuskan" : "Hubungkan"}
            </button>
            {(state === "connected" || state === "error") && (
              <button
                type="button"
                disabled={pending || dirty}
                onClick={() => run("reconnect")}
              >
                <RefreshCw size={14} />
                Hubungkan ulang
              </button>
            )}
          </>
        )}
      </footer>
      <small role="status">
        {busy
          ? "Memproses…"
          : message ||
            (retrying
              ? "Mencoba kembali secara otomatis."
              : item.reason === "ended"
                ? "Hubungkan lagi saat siaran berikutnya dimulai."
                : item.reason === "offline"
                  ? "Pastikan akun sedang LIVE."
                  : id === "tiktok" && state === "error"
                    ? "Periksa username dan jaringan lalu coba lagi."
                    : active
                      ? "Putuskan koneksi untuk mengedit."
                      : state === "error"
                        ? "Periksa layanan dan kunci server."
                        : "")}
      </small>
    </form>
  )
}
