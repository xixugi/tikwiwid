import { useEffect, useState } from "react"
import { ArrowUp, ArrowDown, GripVertical, Trash2, Plus } from "lucide-react"
import {
  isObsAction,
  type ObsSource,
  type ObsFilter,
  type RuleAction,
} from "@tikwiwid/shared"

const target = { sceneName: "", sourceName: "", sceneItemId: 0 }
const defaults: Record<RuleAction["type"], RuleAction> = {
  alert: { type: "alert", text: "Terima kasih, {name}!", durationMs: 3000 },
  chime: { type: "chime" },
  delay: { type: "delay", ms: 1000 },
  switchScene: { type: "switchScene", sceneName: "" },
  setSourceVisibility: {
    type: "setSourceVisibility",
    ...target,
    visible: true,
  },
  setText: { type: "setText", ...target, text: "{name}" },
  setFilterEnabled: {
    type: "setFilterEnabled",
    ...target,
    filterName: "",
    enabled: true,
  },
}
export const actionLabels = {
  alert: "Alert overlay",
  chime: "Nada notifikasi",
  delay: "Jeda",
  switchScene: "OBS · Ganti scene",
  setSourceVisibility: "OBS · Visibilitas sumber",
  setFilterEnabled: "OBS · Filter",
  setText: "OBS · Ubah teks",
}

export function describeAction(a: RuleAction) {
  switch (a.type) {
    case "alert":
      return a.text + " · " + a.durationMs + " ms"
    case "delay":
      return a.ms + " ms"
    case "chime":
      return actionLabels.chime
    case "switchScene":
      return "Scene → " + a.sceneName
    case "setSourceVisibility":
      return (a.visible ? "Tampilkan " : "Sembunyikan ") + a.sourceName
    case "setText":
      return a.sourceName + " → " + a.text
    case "setFilterEnabled":
      return a.filterName + (a.enabled ? " aktif" : " nonaktif")
  }
}

type ObsRule = Extract<RuleAction, { sceneName: string }>
function ObsFields({
  action: a,
  apiKey,
  update,
}: {
  action: ObsRule
  apiKey: string
  update: (a: RuleAction) => void
}) {
  const [scenes, setScenes] = useState<string[]>([])
  const [sources, setSources] = useState<ObsSource[]>([])
  const [filters, setFilters] = useState<ObsFilter[]>([])
  const [error, setError] = useState("")
  const [refresh, setRefresh] = useState(0)
  const selected = "sourceName" in a ? a.sourceName : ""
  useEffect(() => {
    const abort = new AbortController()
    async function get(path: string) {
      const res = await fetch("/api/obs/" + path, {
        headers: { Authorization: "Bearer " + apiKey },
        signal: abort.signal,
      })
      const data = await res.json()
      if (!res.ok) throw Error(data.error)
      return data
    }
    async function load() {
      setError("")
      setSources([])
      setFilters([])
      if (!apiKey) {
        setScenes([])
        return
      }
      try {
        setScenes((await get("scenes")).scenes)
        if (a.sceneName && a.type !== "switchScene")
          setSources(
            (await get("sources?sceneName=" + encodeURIComponent(a.sceneName)))
              .sources,
          )
        if (a.type === "setFilterEnabled" && selected)
          setFilters(
            (await get("filters?sourceName=" + encodeURIComponent(selected)))
              .filters,
          )
      } catch (e) {
        if (!abort.signal.aborted)
          setError(e instanceof Error ? e.message : "Gagal memuat OBS.")
      }
    }
    const timer = setTimeout(() => void load(), 350)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [apiKey, a.sceneName, a.type, selected, refresh])
  return (
    <>
      <label>
        Scene
        <select
          value={a.sceneName}
          onChange={(e) =>
            update({
              ...defaults[a.type],
              sceneName: e.target.value,
            } as ObsRule)
          }
        >
          <option value="">Pilih scene</option>
          {[...new Set([a.sceneName, ...scenes])].filter(Boolean).map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {"sourceName" in a && (
        <label>
          Sumber
          <select
            value={a.sourceName ? String(a.sceneItemId) : ""}
            onChange={(e) => {
              const item = sources.find(
                (s) => String(s.sceneItemId) === e.target.value,
              )
              const patch = {
                sourceName: item?.sourceName ?? "",
                sceneItemId: item?.sceneItemId ?? 0,
              }
              update(
                a.type === "setFilterEnabled"
                  ? { ...a, ...patch, filterName: "" }
                  : { ...a, ...patch },
              )
            }}
          >
            <option value="">Pilih sumber</option>
            {a.sourceName &&
              !sources.some((s) => s.sceneItemId === a.sceneItemId) && (
                <option value={a.sceneItemId}>{a.sourceName}</option>
              )}
            {sources
              .filter((s) => a.type !== "setText" || s.isText)
              .map((s) => (
                <option key={s.sceneItemId} value={s.sceneItemId}>
                  {s.sourceName} · #{s.sceneItemId}
                </option>
              ))}
          </select>
        </label>
      )}
      {a.type === "setFilterEnabled" && (
        <label>
          Filter
          <select
            value={a.filterName}
            onChange={(e) => update({ ...a, filterName: e.target.value })}
          >
            <option value="">Pilih filter</option>
            {[...new Set([a.filterName, ...filters.map((f) => f.filterName)])]
              .filter(Boolean)
              .map((f) => (
                <option key={f}>{f}</option>
              ))}
          </select>
        </label>
      )}
      {a.type === "setFilterEnabled" && (
        <label className="rule-check">
          <input
            type="checkbox"
            checked={a.enabled}
            onChange={(e) => update({ ...a, enabled: e.target.checked })}
          />
          Aktifkan filter
        </label>
      )}
      {a.type === "setSourceVisibility" && (
        <label className="rule-check">
          <input
            type="checkbox"
            checked={a.visible}
            onChange={(e) => update({ ...a, visible: e.target.checked })}
          />
          Tampilkan sumber
        </label>
      )}
      {a.type === "setText" && (
        <label>
          Teks OBS
          <input
            value={a.text}
            onChange={(e) => update({ ...a, text: e.target.value })}
          />
        </label>
      )}
      {error && (
        <button onClick={() => setRefresh((x) => x + 1)}>
          {error} Coba lagi
        </button>
      )}
    </>
  )
}

export function RuleActions({
  actions,
  change,
  apiKey,
}: {
  actions: RuleAction[]
  change: (list: RuleAction[]) => void
  apiKey: string
}) {
  const move = (from: number, to: number) => {
    if (
      !Number.isInteger(from) ||
      from < 0 ||
      from >= actions.length ||
      to < 0 ||
      to >= actions.length
    )
      return
    const list = [...actions]
    list.splice(to, 0, ...list.splice(from, 1))
    change(list)
  }
  return (
    <>
      {actions.map((a, i) => {
        const update = (next: RuleAction) =>
          change(actions.map((old, n) => (n === i ? next : old)))
        return (
          <div
            className="action-row"
            key={i}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const from = e.dataTransfer.getData("application/x-rule-action")
              if (from) move(Number(from), i)
            }}
          >
            <div className="action-heading">
              <span
                draggable
                onDragStart={(e) =>
                  e.dataTransfer.setData("application/x-rule-action", String(i))
                }
              >
                <GripVertical size={15} />
                {i + 1}
              </span>
              <select
                aria-label={"Jenis aksi " + (i + 1)}
                value={a.type}
                onChange={(e) =>
                  update(defaults[e.target.value as RuleAction["type"]])
                }
              >
                {Object.entries(actionLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                aria-label={"Naikkan aksi " + (i + 1)}
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                aria-label={"Turunkan aksi " + (i + 1)}
                disabled={i === actions.length - 1}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={14} />
              </button>
              <button
                aria-label={"Hapus aksi " + (i + 1)}
                disabled={actions.length === 1}
                onClick={() => change(actions.filter((_, n) => n !== i))}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div className="rule-fields">
              {a.type === "alert" && (
                <>
                  <label>
                    Pesan alert
                    <input
                      value={a.text}
                      maxLength={500}
                      onChange={(e) => update({ ...a, text: e.target.value })}
                    />
                  </label>
                  <label>
                    Durasi (ms)
                    <input
                      type="number"
                      min={500}
                      max={30000}
                      value={a.durationMs}
                      onChange={(e) =>
                        update({ ...a, durationMs: Number(e.target.value) })
                      }
                    />
                  </label>
                </>
              )}
              {a.type === "delay" && (
                <label>
                  Jeda (ms)
                  <input
                    type="number"
                    min={1}
                    max={60000}
                    value={a.ms}
                    onChange={(e) =>
                      update({ ...a, ms: Number(e.target.value) })
                    }
                  />
                </label>
              )}
              {isObsAction(a) && (
                <ObsFields apiKey={apiKey} action={a} update={update} />
              )}
            </div>
          </div>
        )
      })}
      <button
        disabled={actions.length >= 20}
        onClick={() => change([...actions, defaults.delay])}
      >
        <Plus size={14} />
        Tambah aksi
      </button>
    </>
  )
}
