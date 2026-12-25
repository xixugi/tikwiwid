import { useEffect, useState } from "react"
import { Plus, Play, Save, Trash2 } from "lucide-react"
import {
  isObsAction,
  ruleSchema,
  type Rule,
  type RuleAction,
  type AppEvent,
} from "@tikwiwid/shared"
import { RuleActions, describeAction } from "./RuleActions"
import "./rules.css"

const triggers = {
  gift: "Gift",
  chat: "Chat",
  command: "Perintah",
  donation: "Donasi",
  viewer_count: "Jumlah penonton",
}
type Trigger = Rule["trigger"]
const presets: Record<Trigger["type"], Trigger> = {
  gift: { type: "gift", giftName: "Rose", minCount: 5, minDiamonds: 0 },
  chat: { type: "chat" },
  command: { type: "command", command: "!halo" },
  donation: { type: "donation", minAmount: 10000 },
  viewer_count: { type: "viewer_count", minViewers: 100 },
}
function fresh(): Rule {
  return {
    id: crypto.randomUUID(),
    name: "",
    enabled: false,
    trigger: presets.gift,
    priority: 10,
    mode: "queue",
    cooldownMs: 0,
    userCooldownMs: 0,
    actions: [
      { type: "alert", text: "Terima kasih, {name}!", durationMs: 3000 },
    ],
  }
}
function NumberField({
  label,
  value,
  onChange,
  max = 86400000,
}: {
  label: string
  value?: number
  onChange: (n: number) => void
  max?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={0}
        max={max}
        value={value ?? 0}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  )
}
function TriggerFields({
  trigger: t,
  change,
}: {
  trigger: Trigger
  change: (t: Trigger) => void
}) {
  return (
    <div className="rule-fields">
      <label>
        Pemicu
        <select
          value={t.type}
          onChange={(e) => change(presets[e.target.value as Trigger["type"]])}
        >
          {Object.entries(triggers).map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {t.type === "gift" && (
        <>
          <label>
            Nama gift
            <input
              value={t.giftName ?? ""}
              placeholder="Semua gift"
              onChange={(e) =>
                change({ ...t, giftName: e.target.value || undefined })
              }
            />
          </label>
          <NumberField
            label="Jumlah minimal"
            value={t.minCount}
            onChange={(minCount) => change({ ...t, minCount })}
          />
          <NumberField
            label="Diamond per gift minimal"
            value={t.minDiamonds}
            onChange={(minDiamonds) => change({ ...t, minDiamonds })}
          />
        </>
      )}
      {t.type === "chat" && (
        <label>
          Kata kunci
          <input
            value={t.contains ?? ""}
            placeholder="Semua chat"
            onChange={(e) =>
              change({ ...t, contains: e.target.value || undefined })
            }
          />
        </label>
      )}
      {t.type === "command" && (
        <label>
          Perintah
          <input
            value={t.command}
            onChange={(e) => change({ ...t, command: e.target.value })}
          />
        </label>
      )}
      {t.type === "donation" && (
        <NumberField
          label="Minimal (Rp)"
          value={t.minAmount}
          onChange={(minAmount) => change({ ...t, minAmount })}
          max={Number.MAX_SAFE_INTEGER}
        />
      )}
      {t.type === "viewer_count" && (
        <NumberField
          label="Penonton minimal"
          value={t.minViewers}
          onChange={(minViewers) => change({ ...t, minViewers })}
        />
      )}
    </div>
  )
}
type Preview = { matched: boolean; actions: RuleAction[] }
function sample(
  t: Trigger,
  value: string,
  n: number,
  diamonds: number,
): AppEvent {
  const base = {
    id: crypto.randomUUID(),
    source: "simulator" as const,
    timestamp: Date.now(),
    user: { id: "demo", username: "ayu", nickname: "Ayu" },
  }
  switch (t.type) {
    case "gift":
      return {
        ...base,
        type: "gift",
        gift: { id: 1, name: value, diamondValue: diamonds },
        count: n,
      }
    case "donation":
      return {
        ...base,
        type: "donation",
        donorName: "Ayu",
        amount: n,
        currency: "IDR",
        message: value,
      }
    case "viewer_count":
      return { ...base, type: t.type, count: n }
    default:
      return { ...base, type: "chat", message: value }
  }
}
export function RulesPage() {
  const [rules, setRules] = useState<Rule[]>([])
  const [version, setVersion] = useState("")
  const [draft, setDraft] = useState<Rule>(fresh)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [info, setInfo] = useState("")
  const [key, setKey] = useState("")
  const [value, setValue] = useState("Rose")
  const [amount, setAmount] = useState(5)
  const [diamonds, setDiamonds] = useState(1)
  const [preview, setPreview] = useState<Preview>()
  const t = draft.trigger
  const saved = rules.find((r) => r.id === draft.id)
  const obs =
    draft.actions.some(isObsAction) || saved?.actions.some(isObsAction)
  const clear = () => {
    setError("")
    setInfo("")
    setPreview(undefined)
  }
  function example(trigger: Trigger) {
    setValue(
      trigger.type === "gift"
        ? trigger.giftName || "Rose"
        : trigger.type === "command"
          ? trigger.command
          : trigger.type === "chat"
            ? trigger.contains || "Halo"
            : "Terima kasih",
    )
    setAmount(
      trigger.type === "gift"
        ? Math.max(trigger.minCount ?? 1, 1)
        : trigger.type === "donation"
          ? (trigger.minAmount ?? 10000)
          : trigger.type === "viewer_count"
            ? (trigger.minViewers ?? 100)
            : 1,
    )
    setDiamonds(
      trigger.type === "gift" ? Math.max(trigger.minDiamonds ?? 1, 1) : 1,
    )
  }
  function select(rule: Rule) {
    setDraft(rule)
    example(rule.trigger)
    clear()
  }
  function edit(fields: Partial<Rule>) {
    clear()
    setDraft({ ...draft, ...fields })
  }
  useEffect(() => {
    const c = new AbortController()
    fetch("/api/rules", { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error()
        const data = await r.json()
        if (c.signal.aborted) return
        setVersion(r.headers.get("etag") ?? "")
        setRules(data.rules)
        if (data.rules.length) select(data.rules[0])
      })
      .catch(() => {
        if (!c.signal.aborted)
          setError("Gagal memuat aturan. Muat ulang halaman.")
      })
    return () => c.abort()
  }, [])
  async function submit(mode: "save" | "delete" | "test") {
    clear()
    const parsed = ruleSchema.safeParse(
      mode === "test" && !draft.name.trim()
        ? { ...draft, name: "Pratinjau" }
        : draft,
    )
    if (mode !== "delete" && !parsed.success) {
      setError(
        "Periksa isian " +
          parsed.error.issues[0].path.join(".") +
          ". Lengkapi nama, kondisi dan minimal satu aksi selain jeda.",
      )
      return
    }
    if (
      mode === "delete" &&
      !window.confirm("Hapus aturan " + saved?.name + "?")
    )
      return
    if (
      mode === "save" &&
      obs &&
      draft.enabled &&
      !window.confirm(
        "Aktifkan aksi otomatis OBS untuk event live sesuai aturan ini?",
      )
    )
      return
    const next =
      mode === "delete"
        ? rules.filter((r) => r.id !== draft.id)
        : saved
          ? rules.map((r) => (r.id === draft.id ? draft : r))
          : [...rules, draft]
    setBusy(true)
    try {
      const test = mode === "test"
      const res = await fetch(test ? "/api/rules/test" : "/api/rules", {
        method: test ? "POST" : "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(!test ? { "If-Match": version } : {}),
          ...(!test && obs && key ? { Authorization: "Bearer " + key } : {}),
        },
        body: JSON.stringify(
          test
            ? { rule: parsed.data, event: sample(t, value, amount, diamonds) }
            : next,
        ),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || "Permintaan gagal.")
        return
      }
      if (test) {
        setPreview(data)
        return
      }
      setRules(data.rules)
      setVersion(res.headers.get("etag") ?? "")
      select(
        data.rules.find((r: Rule) => r.id === draft.id) ??
          data.rules[0] ??
          fresh(),
      )
      setInfo(mode === "delete" ? "Aturan dihapus." : "Aturan tersimpan.")
    } catch {
      setError("Server tidak dapat dijangkau.")
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="rules-page">
      <aside>
        <button
          className="primary"
          disabled={busy}
          onClick={() => select(fresh())}
        >
          <Plus size={15} />
          Aturan baru
        </button>
        <p>
          {rules.filter((r) => r.enabled).length} aktif · {rules.length}{" "}
          tersimpan
        </p>
        {rules.map((rule) => (
          <button
            key={rule.id}
            disabled={busy}
            aria-pressed={draft.id === rule.id}
            onClick={() => select(rule)}
          >
            <span className={rule.enabled ? "on" : ""} />
            <div>
              {rule.name}
              <small>
                {triggers[rule.trigger.type]} · {rule.actions.length} aksi
              </small>
            </div>
          </button>
        ))}
      </aside>
      <fieldset className="rule-editor" disabled={busy || !version}>
        <header>
          <label>
            Nama aturan
            <input
              value={draft.name}
              maxLength={100}
              placeholder="Contoh: Sambut gift Rose"
              onChange={(e) => edit({ name: e.target.value })}
            />
          </label>
          <label className="rule-check">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => edit({ enabled: e.target.checked })}
            />
            Aktif
          </label>
        </header>
        <h3>1 · Pemicu dan kondisi</h3>
        <TriggerFields
          trigger={t}
          change={(trigger) => {
            edit({ trigger })
            if (trigger.type !== t.type) example(trigger)
          }}
        />
        <h3>2 · Urutan aksi</h3>
        <small>
          Variabel teks · {"{name}  {gift}  {count}  {amount}  {message}"}
        </small>
        {obs && (
          <label>
            Kunci API Tikwiwid untuk OBS
            <input
              type="password"
              autoComplete="off"
              placeholder="API_KEY server"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </label>
        )}
        <RuleActions
          actions={draft.actions}
          change={(actions) => edit({ actions })}
          apiKey={key}
        />
        <h3>3 · Antrean dan cooldown</h3>
        <div className="rule-fields">
          <label>
            Saat sibuk
            <select
              value={draft.mode}
              onChange={(e) => edit({ mode: e.target.value as Rule["mode"] })}
            >
              <option value="queue">Antre</option>
              <option value="skip">Lewati</option>
            </select>
          </label>
          <NumberField
            label="Prioritas (0–100)"
            value={draft.priority}
            onChange={(priority) => edit({ priority })}
            max={100}
          />
          <NumberField
            label="Global (ms)"
            value={draft.cooldownMs}
            onChange={(cooldownMs) => edit({ cooldownMs })}
          />
          <NumberField
            label="Per pengguna (ms)"
            value={draft.userCooldownMs}
            onChange={(userCooldownMs) => edit({ userCooldownMs })}
          />
        </div>
        <details open onChange={() => setPreview(undefined)}>
          <summary>Simulator aturan</summary>
          <small>
            Uji kondisi dan urutan tanpa menjalankan aksi, termasuk saat aturan
            nonaktif.
          </small>
          <div className="rule-fields">
            {t.type !== "viewer_count" && (
              <label>
                {t.type === "gift" ? "Gift uji" : "Pesan uji"}
                <input
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </label>
            )}
            {t.type !== "chat" && t.type !== "command" && (
              <NumberField
                label={
                  t.type === "donation" ? "Nominal uji (Rp)" : "Jumlah uji"
                }
                value={amount}
                onChange={setAmount}
              />
            )}
            {t.type === "gift" && (
              <NumberField
                label="Diamond per gift uji"
                value={diamonds}
                onChange={setDiamonds}
              />
            )}
            <button onClick={() => submit("test")}>
              <Play size={14} />
              Uji aturan
            </button>
          </div>
          {preview && (
            <div role="status">
              {preview.matched
                ? "Cocok · pratinjau aksi"
                : "Tidak cocok · tidak ada aksi"}
              {preview.actions.map((a, i) => (
                <p key={i}>
                  {i + 1}. {describeAction(a)}
                </p>
              ))}
            </div>
          )}
        </details>
        <footer>
          {saved && (
            <button onClick={() => submit("delete")}>
              <Trash2 size={14} />
              Hapus
            </button>
          )}
          <span role="status">{info}</span>
          <button className="primary" onClick={() => submit("save")}>
            <Save size={14} />
            Simpan aturan
          </button>
        </footer>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </section>
  )
}
