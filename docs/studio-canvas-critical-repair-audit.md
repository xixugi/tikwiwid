# Studio Canvas Critical Repair Audit

## Root causes verified

1. Local canvas uses percentage coordinates for drag/move and viewport percentage for source layout, while the logical 1920×1080 canvas and Properties panel have no shared conversion contract.
2. The canvas has pointer-down drag logic but no pointer capture, resize handles, rotation handle, marquee/multi-select, snap, undo/redo, or keyboard move transaction.
3. The Properties panel is mostly generic/OBS-oriented and not fully source-specific.
4. Source drag listeners are attached to window globally per pointer-down, with no RAF batching or pointer capture.
5. Widget sources call shared `WidgetRenderer`, but Studio source dimensions/style can be inconsistent with intrinsic widget layout.
6. Editor selection borders are mixed into canvas source elements; live and editor layers are not separated.
7. Scene/source persistence is settings-based and no command history exists.

## Existing reusable surfaces

- Local scenes/source state and settings persistence exist in `StudioWorkspace.tsx`.
- `WidgetRenderer.tsx` provides shared actual widget components.
- Overlay and OBS/Widget API routes exist.
- Source Library is now registry-driven and separate from legacy five-option modal.

## Current phase

Phase 1: logical coordinate model and pointer drag/selection baseline.

This pass will:

- Introduce logical transform fields separate from preview percentages.
- Convert pointer movement from preview pixels to logical canvas pixels.
- Use pointer capture and one transaction per drag.
- Sync drag results to Properties.
- Keep long float values out of UI.

External/unsupported:

- Native OBS continuous preview requires OBS preview transport.
- Native 60 FPS OBS frame transport is not implemented.
- Browser/OBS media/capture integrations require permissions/runtime.
