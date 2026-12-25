import { useEffect, useRef, useState } from "react"
import { LockKeyhole, MonitorPlay, RefreshCw } from "lucide-react"
import {
  obsActionSchema,
  type ObsAction,
  type ObsSource,
  type ObsFilter,
} from "@tikwiwid/shared"

type Catalog = { activeScene: string; scenes: string[]; hotkeys: string[] }
class ControlError extends Error {}
export function ObsControls() {
  const [key, setKey] = useState("")
  const [catalog, setCatalog] = useState<Catalog>()
  const [scene, setScene] = useState("")
  const [sources, setSources] = useState<ObsSource[]>([])
  const [sourceId, setSourceId] = useState<number>()
  const [filters, setFilters] = useState<ObsFilter[]>([])
  const [filterName, setFilterName] = useState("")
  const [text, setText] = useState("")
  const [hotkey, setHotkey] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const [configured, setConfigured] = useState<boolean>()
  const guard = useRef(false)
  const confirmHotkey = useRef<HTMLDialogElement>(null)
  const source = sources.find((item) => item.sceneItemId === sourceId)
  const filter = filters.find((item) => item.filterName === filterName)
  const target = source && {
    sceneName: scene,
    sourceName: source.sourceName,
    sceneItemId: source.sceneItemId,
  }

  useEffect(() => {
    const controller = new AbortController()
    fetch("/api/obs/status", { signal: controller.signal })
      .then((r) => r.json())
      .then((data) => setConfigured(data.status.controlsConfigured))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  async function request<T>(path: string, action?: ObsAction): Promise<T> {
    const response = await fetch("/api/obs/" + path, {
      method: action ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        ...(action ? { "Content-Type": "application/json" } : {}),
      },
      body: action ? JSON.stringify(action) : undefined,
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    })
    const data = await response.json()
    if (!response.ok) {
      if (response.status === 401 || response.status === 503) {
        setCatalog(undefined)
        setKey("")
      }
      throw new ControlError(data.error || "Kontrol OBS tidak tersedia.")
    }
    return data
  }
  async function run(task: () => Promise<void>) {
    if (guard.current) return
    guard.current = true
    setBusy(true)
    setMessage("")
    setError("")
    try {
      await task()
    } catch (e) {
      setError(
        e instanceof ControlError
          ? e.message
          : "Periksa koneksi dan kondisi OBS sebelum mencoba lagi.",
      )
    } finally {
      guard.current = false
      setBusy(false)
    }
  }
  async function loadSource(item?: ObsSource) {
    setSourceId(item?.sceneItemId)
    setFilters([])
    setFilterName("")
    setText("")
    if (!item) return
    const result = await request<{ filters: ObsFilter[] }>(
      "filters?sourceName=" + encodeURIComponent(item.sourceName),
    )
    setFilters(result.filters)
    setFilterName(result.filters[0]?.filterName ?? "")
  }
  async function loadScene(name: string) {
    setScene(name)
    setSources([])
    await loadSource()
    if (!name) return
    const result = await request<{ sources: ObsSource[] }>(
      "sources?sceneName=" + encodeURIComponent(name),
    )
    setSources(result.sources)
    await loadSource(result.sources[0])
  }
  async function refresh() {
    const [list, shortcuts] = await Promise.all([
      request<Omit<Catalog, "hotkeys">>("scenes"),
      request<{ hotkeys: string[] }>("hotkeys"),
    ])
    setCatalog({ ...list, ...shortcuts })
    setHotkey("")
    await loadScene(list.activeScene)
  }
  function send(action: ObsAction) {
    if (!obsActionSchema.safeParse(action).success) {
      setError("Periksa pilihan dan isi perintah.")
      return
    }
    void run(async () => {
      await request("action", action)
      if (action.type === "switchScene")
        setCatalog(
          (current) => current && { ...current, activeScene: action.sceneName },
        )
      if (action.type === "setSourceVisibility")
        setSources((items) =>
          items.map((s) =>
            s.sceneItemId === action.sceneItemId
              ? { ...s, visible: action.visible }
              : s,
          ),
        )
      if (action.type === "setFilterEnabled")
        setFilters((items) =>
          items.map((f) =>
            f.filterName === action.filterName
              ? { ...f, enabled: action.enabled }
              : f,
          ),
        )
      if (action.type === "setText") setText("")
      if (action.type === "triggerHotkey") setHotkey("")
      setMessage("OBS menerima perintah.")
    })
  }
  return (
    <section className="service obs-panel" aria-label="Kontrol OBS">
      <header>
        <MonitorPlay size={18} />
        <h3>Kontrol OBS</h3>
        {catalog && (
          <>
            <span data-state="connected">Program · {catalog.activeScene}</span>
            <button disabled={busy} onClick={() => run(refresh)}>
              <RefreshCw size={14} />
              Perbarui daftar
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setCatalog(undefined)
                setKey("")
                setText("")
                setMessage("")
                setError("")
              }}
            >
              <LockKeyhole size={14} />
              Kunci
            </button>
          </>
        )}
      </header>
      {configured === false ? (
        <small>
          Tetapkan API_KEY di lingkungan server, lalu mulai ulang backend untuk
          mengaktifkan kontrol.
        </small>
      ) : !catalog ? (
        <form
          className="obs-line"
          onSubmit={(e) => {
            e.preventDefault()
            void run(refresh)
          }}
        >
          <label>
            Kunci API Tikwiwid
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              disabled={busy}
              placeholder="API_KEY server"
            />
          </label>
          <button className="save" disabled={!key.trim() || busy}>
            Buka kontrol
          </button>
        </form>
      ) : (
        <fieldset disabled={busy} className="obs-tools">
          <div className="obs-line">
            <label>
              Scene
              <select
                value={scene}
                onChange={(e) => {
                  const name = e.target.value
                  void run(() => loadScene(name))
                }}
              >
                {catalog.scenes.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button
              className="save"
              disabled={!scene || scene === catalog.activeScene}
              onClick={() => send({ type: "switchScene", sceneName: scene })}
            >
              Tayangkan
            </button>
          </div>
          <div className="obs-line">
            <label>
              Sumber
              <select
                disabled={!sources.length}
                value={sourceId ?? ""}
                onChange={(e) => {
                  const item = sources.find(
                    (s) => s.sceneItemId === Number(e.target.value),
                  )
                  void run(() => loadSource(item))
                }}
              >
                {!sources.length && <option value="">Tidak ada sumber</option>}
                {sources.map((s) => (
                  <option key={s.sceneItemId} value={s.sceneItemId}>
                    {s.sourceName} · #{s.sceneItemId}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!target}
              onClick={() =>
                target &&
                send({
                  type: "setSourceVisibility",
                  ...target,
                  visible: !source?.visible,
                })
              }
            >
              {source?.visible ? "Sembunyikan" : "Tampilkan"}
            </button>
          </div>
          <div className="obs-line">
            <label>
              Filter sumber
              <select
                value={filterName}
                disabled={!filters.length}
                onChange={(e) => setFilterName(e.target.value)}
              >
                {!filters.length && <option value="">Tidak ada filter</option>}
                {filters.map((f) => (
                  <option key={f.filterName}>{f.filterName}</option>
                ))}
              </select>
            </label>
            <button
              disabled={!filter || !target}
              onClick={() =>
                target &&
                filter &&
                send({
                  type: "setFilterEnabled",
                  ...target,
                  filterName,
                  enabled: !filter.enabled,
                })
              }
            >
              {filter?.enabled ? "Nonaktifkan" : "Aktifkan"}
            </button>
          </div>
          {source?.isText && target && (
            <div className="obs-line">
              <label>
                Teks baru
                <input
                  value={text}
                  maxLength={4096}
                  placeholder="Isi sumber teks"
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <button
                disabled={!text}
                onClick={() => send({ type: "setText", ...target, text })}
              >
                Ubah teks
              </button>
            </div>
          )}
          <div className="obs-line">
            <label>
              Hotkey
              <select
                value={hotkey}
                onChange={(e) => setHotkey(e.target.value)}
              >
                <option value="">Pilih hotkey</option>
                {catalog.hotkeys.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
            <button
              disabled={!hotkey}
              onClick={() => confirmHotkey.current?.showModal()}
            >
              Jalankan…
            </button>
            <dialog
              ref={confirmHotkey}
              className="obs-confirm"
              aria-labelledby="hotkey-title"
            >
              <h3 id="hotkey-title">Jalankan hotkey OBS?</h3>
              <p>
                <strong>{hotkey}</strong> dapat mengubah siaran atau rekaman.
                Periksa fungsi pintasan ini di OBS.
              </p>
              <footer>
                <button
                  autoFocus
                  onClick={() => confirmHotkey.current?.close()}
                >
                  Batal
                </button>
                <button
                  className="save"
                  onClick={() => {
                    confirmHotkey.current?.close()
                    send({
                      type: "triggerHotkey",
                      hotkeyName: hotkey,
                      confirmed: true,
                    })
                  }}
                >
                  Konfirmasi dan jalankan
                </button>
              </footer>
            </dialog>
          </div>
        </fieldset>
      )}
      {error ? (
        <small role="alert">{error}</small>
      ) : (
        <small role="status">
          {busy
            ? "Memproses…"
            : message ||
              (catalog
                ? "Pilih scene untuk melihat sumber. Tekan Tayangkan untuk mengganti program."
                : "Kunci hanya disimpan selama panel terbuka.")}
        </small>
      )}
    </section>
  )
}
