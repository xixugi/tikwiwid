# Studio Workspace Redesign and Functional Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (if available) or native task-by-task implementation.

**Goal:** Menjadikan Studio viewport production workspace yang tetap berguna tanpa OBS, memisahkan state Local Studio dan OBS, serta menghilangkan scene/chat/performance dummy.

**Architecture:** Existing React/Vite dashboard remains the shell. Studio local state owns local scenes/sources/preview/program selection and persists through application settings. OBS mode reads and controls OBS only through authenticated backend routes. Browser preview is a real local renderer or explicit OBS transport limitation, never a fake live preview.

**Tech Stack:** React, TypeScript, Vite, Fastify/Bun, existing settings API, OBS WebSocket v5.

**Spec:** Pasted `TIKWIWID STUDIO — Professional Broadcast Workspace Redesign and Functional Implementation` (848 lines).

## Global Constraints

- Studio fits desktop viewport; no page-level scroll.
- Local Studio works without OBS.
- Credentials stay server-side and are not in toolbar/sessionStorage.
- No fake live chat/viewer/performance values.
- OBS streaming/recording state only appears from confirmed engine state.
- Preserve existing widgets/browser-source/rules integrations.

## Review Focus

- Disconnect OBS: Local Studio still creates scenes/sources and preview remains usable.
- Reconnect/change OBS: local scenes are not overwritten without explicit import/sync.
- No API key in frontend: control routes show secure settings prerequisite.
- Reload: local scenes, sources, and layout survive.
- Small 1280×720 viewport: critical mixer/status controls remain accessible.
- Empty local workspace: clear Create Scene action, not oversized unusable canvas.

---

## Execution order

### Phase A — Studio shell and honest state

- Remove hardcoded Studio scenes/sources/chat/viewer/performance.
- Separate Local Studio and OBS mode.
- Remove API key input from toolbar/sessionStorage.
- Make Preview Canvas useful in Local mode; disconnected OBS has actionable empty/error state.
- Fit viewport with no critical panel clip.

### Phase B — Local scenes and sources

- Create/rename/duplicate/delete/reorder local scenes.
- Create local sources (text, shape, browser widget, image/video where available).
- Selection sync with canvas and properties.
- Drag/resize/transform local sources in canvas.
- Persist via settings/API.

### Phase C — OBS connection and sync

- Move credential form to Koneksi/Settings.
- Test/connect/disconnect/reconnect states.
- Retrieve scenes/sources and explicit import/sync.
- Confirm actual streaming/recording/statistics before status.

### Phase D — Context and multimedia

- Real chat empty state and platform connection action.
- Event list from actual event API.
- Media queue integration.
- Web Audio mixer and OBS meter distinction.
- Transition and status bar.

### Phase E — Verification

- 1280×720, 1366×768, 1440×900, 1920×1080 layout checks.
- Typecheck/build/full test.
- Document external credentials and transport limitations.
