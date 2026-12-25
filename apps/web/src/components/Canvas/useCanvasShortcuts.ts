import { useEffect } from "react"

export interface CanvasShortcutHandlers {
  onSelectAll?: () => void
  onDelete?: () => void
  onDuplicate?: () => void
  onToggleLock?: () => void
  onUndo?: () => void
  onRedo?: () => void
  onZoomToFit?: () => void
  onArrowMove?: (dx: number, dy: number) => void
  onEscape?: () => void
  onCopy?: () => void
  onPaste?: () => void
  onCut?: () => void
  onGroup?: () => void
  onUngroup?: () => void
}

/**
 * Canvas keyboard shortcuts hook
 * Automatically handles common editor shortcuts
 */
export function useCanvasShortcuts(handlers: CanvasShortcutHandlers) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      const isInput = ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName)

      // Don't intercept if typing in input
      if (isInput && event.key !== "Escape") return

      // Select All - Ctrl+A / Cmd+A
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        event.preventDefault()
        handlers.onSelectAll?.()
        return
      }

      // Delete - Delete or Backspace
      if ((event.key === "Delete" || event.key === "Backspace") && !isInput) {
        event.preventDefault()
        handlers.onDelete?.()
        return
      }

      // Duplicate - Ctrl+D / Cmd+D
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "d") {
        event.preventDefault()
        handlers.onDuplicate?.()
        return
      }

      // Lock - Ctrl+L / Cmd+L
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
        event.preventDefault()
        handlers.onToggleLock?.()
        return
      }

      // Undo - Ctrl+Z / Cmd+Z
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault()
        handlers.onUndo?.()
        return
      }

      // Redo - Ctrl+Shift+Z / Cmd+Shift+Z or Ctrl+Y / Cmd+Y
      if (
        ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "z") ||
        ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y")
      ) {
        event.preventDefault()
        handlers.onRedo?.()
        return
      }

      // Zoom to fit - Z
      if (event.key.toLowerCase() === "z" && !isInput && !event.ctrlKey && !event.metaKey) {
        event.preventDefault()
        handlers.onZoomToFit?.()
        return
      }

      // Arrow keys for movement
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key) && !isInput) {
        event.preventDefault()
        const delta = event.shiftKey ? 10 : 1
        const moves: Record<string, [number, number]> = {
          ArrowUp: [0, -delta],
          ArrowDown: [0, delta],
          ArrowLeft: [-delta, 0],
          ArrowRight: [delta, 0],
        }
        const [dx, dy] = moves[event.key]
        handlers.onArrowMove?.(dx, dy)
        return
      }

      // Escape
      if (event.key === "Escape") {
        event.preventDefault()
        handlers.onEscape?.()
        return
      }

      // Copy - Ctrl+C / Cmd+C
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
        event.preventDefault()
        handlers.onCopy?.()
        return
      }

      // Paste - Ctrl+V / Cmd+V
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v") {
        event.preventDefault()
        handlers.onPaste?.()
        return
      }

      // Cut - Ctrl+X / Cmd+X
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "x") {
        event.preventDefault()
        handlers.onCut?.()
        return
      }

      // Group - Ctrl+G / Cmd+G
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "g" && !event.shiftKey) {
        event.preventDefault()
        handlers.onGroup?.()
        return
      }

      // Ungroup - Ctrl+Shift+G / Cmd+Shift+G
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === "g") {
        event.preventDefault()
        handlers.onUngroup?.()
        return
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handlers])
}
