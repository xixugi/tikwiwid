import { useEffect, useState } from "react"
import { safeUrl } from "./sourceLibrary"

type Asset = { id: string; name: string; kind: "image" | "video"; url: string }
export function MediaAssets() {
  const [assets, setAssets] = useState<Asset[]>([])
  const [message, setMessage] = useState("")
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    fetch("/api/media")
      .then(async (res) => {
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (Array.isArray(data.media)) setAssets(data.media)
      })
      .catch(() => setMessage("Could not load media"))
  }, [])
  return (
    <section>
      <div className="ops-section-title">
        Media Library <span>Studio → Add source → Media Library</span>
      </div>
      <form
        style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: 12 }}
        onSubmit={async (e) => {
          e.preventDefault()
          const form = e.currentTarget
          const fields = new FormData(form)
          const url = safeUrl(fields.get("url"))
          const name = String(fields.get("name")).trim()
          if (!url || !name) return setMessage("Enter a name and an HTTP or HTTPS URL")
          setSaving(true)
          try {
            const res = await fetch("/api/media", { cache: "no-store" })
            if (!res.ok) throw new Error()
            const { media } = await res.json()
            const next = [...media, { id: crypto.randomUUID(), name, url, kind: fields.get("kind") }]
            const saved = await fetch("/api/media", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(next),
            })
            if (!saved.ok) throw new Error()
            setAssets(next)
            setMessage("Saved to Media Library")
            form.reset()
          } catch {
            setMessage("Could not save media")
          } finally {
            setSaving(false)
          }
        }}
      >
        <input required name="name" placeholder="Media name" />
        <select name="kind" aria-label="Media type">
          <option value="image">Image</option>
          <option value="video">Video</option>
        </select>
        <input required type="url" name="url" placeholder="https://…" aria-label="Media URL" />
        <button type="submit" disabled={saving}>
          Save media
        </button>
      </form>
      <span role="status">{message}</span>
      {assets.map((asset) => (
        <div className="ops-note" key={asset.id}>
          {asset.name} · {asset.kind}
        </div>
      ))}
    </section>
  )
}
