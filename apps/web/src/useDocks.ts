import { useState, useEffect } from "react"

const key = "tikwiwid.docks.v1"
const presets = {
  Default: [220, 280],
  Creator: [240, 320],
  Gaming: [200, 0],
  "Live Commerce": [240, 360],
  Chatting: [0, 360],
  Production: [280, 320],
  "Vertical Streaming": [280, 340],
  Minimal: [0, 0],
}
const initial = { left: 220, right: 280, reverse: false, preset: "Default" }
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null")
    if (
      data &&
      [data.left, data.right].every((n) => Number.isFinite(n) && (n === 0 || (n >= 180 && n <= 380)))
    )
      return { ...initial, ...data } as typeof initial
  } catch {}
  return initial
}
export function useDocks() {
  const [layout, set] = useState(restore)
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(layout))
    } catch {}
  }, [layout])
  function change(patch: Partial<typeof initial>) {
    set((old) => ({ ...old, preset: "Custom", ...patch }))
  }
  function select(name: string) {
    const pair = presets[name as keyof typeof presets]
    if (pair) set({ left: pair[0], right: pair[1], preset: name, reverse: false })
  }
  const size = (n: number) => (n ? "min(" + n + "px, 25%)" : "0px")
  const widths = [size(layout.left), "minmax(0,1fr)", size(layout.right)]
  return {
    layout,
    change,
    select,
    names: Object.keys(presets),
    columns: (layout.reverse ? widths.reverse() : widths).join(" "),
  }
}
