# Fase 2 TikTok and Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan sumber TikTok LIVE dan Simulator yang sama-sama melalui pipeline normalizer, SQLite, event bus, dan WebSocket hingga Overview.

**Architecture:** `packages/shared` mendefinisikan kontrak event baru. Server membungkus `tiktok-live-connector` di `LiveSource`, mengelola koneksi/retry di service, dan memusatkan persistence/publish di `ingestEvent`; frontend membuka Connections dan Simulator dari shell yang ada melalui navigasi state lokal.

**Tech Stack:** Bun, TypeScript strict, Fastify, Zod, SQLite/Drizzle, `tiktok-live-connector` 2.6.x, React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-16-phase-2-tiktok-simulator-design.md`

## Global Constraints

- Semua payload eksternal dinormalisasi lalu divalidasi oleh `appEventSchema`.
- Server bind ke `127.0.0.1`; username TikTok non-rahasia disimpan di settings.
- Satu koneksi TikTok aktif; disconnect manual selalu membatalkan retry.
- Simulator tidak boleh memutasi feed browser secara langsung.
- Tidak menambah router, TanStack Query, Zustand, credential TikTok, OBS, rules, overlay, atau fitur donasi.
- Teks UI Bahasa Indonesia dan layout responsif.

## Review Focus

- Payload gift streak belum selesai harus diabaikan tanpa dianggap error dan diuji.
- Repeat event yang selesai atau reconnect tidak boleh menghasilkan event sukses ganda; jalur ingest memakai ID deterministik bila payload menyediakan ID.
- Disconnect saat timer retry aktif harus mencegah koneksi berikutnya dan diuji.
- Payload library dengan field hilang atau tipe salah harus gagal sebagai event invalid tanpa membuat server crash.
- Simulator `source` selain `simulator` harus ditolak; API key/cookie/token tidak pernah masuk respons status.

---

### Task 1: Shared event schema baru

**Files:**
- Modify: `packages/shared/src/index.ts`
- Modify: `packages/shared/src/index.test.ts`

**Interfaces:**
- Produces: schema dan tipe `LikeEvent`, `FollowEvent`, `ShareEvent`, `JoinEvent`, `StreamStatusEvent` melalui `appEventSchema`.

- [ ] **Step 1:** Tambahkan test valid/invalid untuk event like, follow, share, join, dan stream status.
- [ ] **Step 2:** Jalankan test shared dan pastikan gagal karena skema belum ada.
- [ ] **Step 3:** Tambahkan discriminated union member dan export tipe infer untuk lima event tersebut.
- [ ] **Step 4:** Jalankan typecheck dan test shared; pastikan lulus.

### Task 2: Dependency dan event ingest bersama

**Files:**
- Modify: `apps/server/package.json`
- Create: `apps/server/src/core/ingest-event.ts`
- Test: `apps/server/src/core/ingest-event.test.ts`
- Modify: `apps/server/src/index.ts`

**Interfaces:**
- Consumes: `AppEvent`, `TypedEventBus`, fungsi `insertEvent`.
- Produces: `ingestEvent(event: AppEvent): Promise<void>` yang menyimpan sebelum publish.

- [ ] **Step 1:** Tambahkan dependency `tiktok-live-connector` `^2.6.0` ke workspace server dan jalankan `bun install`.
- [ ] **Step 2:** Tambahkan test bahwa event disimpan lalu subscriber menerima event yang sama.
- [ ] **Step 3:** Implementasikan `createEventIngestor` dengan dependency injection untuk database insert dan event bus.
- [ ] **Step 4:** Ubah route publish agar memakai ingestor; hentikan insert/publish duplikat di route.
- [ ] **Step 5:** Jalankan server test dan typecheck.

### Task 3: Normalizer TikTok

**Files:**
- Create: `apps/server/src/connectors/tiktok/types.ts`
- Create: `apps/server/src/connectors/tiktok/normalizer.ts`
- Test: `apps/server/src/connectors/tiktok/normalizer.test.ts`

**Interfaces:**
- Consumes: payload TikTok `unknown`, `normalizeTikTokEvent(type, payload, now, createId)`.
- Produces: `AppEvent | null`, dengan streak unfinished = `null`.

- [ ] **Step 1:** Tinjau type declaration `TikTokLiveConnection` dan `WebcastEvent` yang terpasang.
- [ ] **Step 2:** Tambahkan fixture fixture minimal chat, gift streak unfinished/sudah selesai/non-streak, follow, share, member, like, roomUser, streamEnd.
- [ ] **Step 3:** Tambahkan test bahwa tiap fixture dinormalisasi ke `AppEvent`, field user terisi, payload invalid ditolak, dan streak unfinished menghasilkan `null`.
- [ ] **Step 4:** Implementasikan parser Zod per handler berdasarkan type package 2.6.x, tanpa meletakkan detail package di modul lain.
- [ ] **Step 5:** Jalankan test normalizer dan typecheck.

### Task 4: LiveSource dan lifecycle retry

**Files:**
- Create: `apps/server/src/connectors/live-source.ts`
- Create: `apps/server/src/connectors/tiktok/tiktok-live-source.ts`
- Create: `apps/server/src/connectors/tiktok/tiktok-connection-service.ts`
- Test: `apps/server/src/connectors/tiktok/tiktok-connection-service.test.ts`

**Interfaces:**
- Produces: `LiveSource`, `LiveSourceStatus`.
- Produces: `TikTokConnectionService.connect(username)`, `disconnect()`, `status()`.
- Consumes: `normalizeTikTokEvent` dan `ingestEvent`.

- [ ] **Step 1:** Implementasikan kontrak `LiveSource` dan status literal yang ditetapkan spec.
- [ ] **Step 2:** Tambahkan fake scheduler/source test untuk connect berhasil, connect gagal, backoff 1/2/4 detik, dan disconnect membatalkan retry.
- [ ] **Step 3:** Implementasikan `TikTokLiveSource` sebagai adapter listener library untuk event yang didukung, extended gift info aktif.
- [ ] **Step 4:** Implementasikan service yang menghindari double connect, memetakan disconnect tak terduga ke reconnect, dan hanya mengingest event normalizer yang valid.
- [ ] **Step 5:** Jalankan test service dan typecheck server.

### Task 5: API koneksi dan simulator

**Files:**
- Create: `apps/server/src/routes/tiktok.ts`
- Create: `apps/server/src/routes/simulator.ts`
- Create: `apps/server/src/app.ts` atau helper register route bila pemisahan diperlukan
- Modify: `apps/server/src/index.ts`
- Test: `apps/server/src/routes/phase2-routes.test.ts`

**Interfaces:**
- Consumes: `TikTokConnectionService`, `ingestEvent`.
- Produces: GET/POST endpoint Fase 2 dengan schema body dan response.

- [ ] **Step 1:** Tambahkan test endpoint connect username kosong/invalid, disconnect, status, dan simulator payload valid/invalid/source salah.
- [ ] **Step 2:** Implementasikan schema username TikTok tanpa `@`, URL, spasi, atau slash; trim satu prefix `@` bila diterima.
- [ ] **Step 3:** Implementasikan route plugin Fastify dan simpan username ke setting `tiktok_username` saat connect.
- [ ] **Step 4:** Route simulator memvalidasi `appEventSchema` dan menolak source selain `simulator`.
- [ ] **Step 5:** Hubungkan service ke server startup tanpa auto-connect pada restart.
- [ ] **Step 6:** Jalankan route test, seluruh server test, dan typecheck.

### Task 6: Klien API frontend

**Files:**
- Create: `apps/web/src/lib/connections.ts`
- Create: `apps/web/src/lib/simulator.ts`
- Test: `apps/web/src/lib/phase2-api.test.ts`

**Interfaces:**
- Produces: `fetchTikTokStatus`, `connectTikTok`, `disconnectTikTok`, `publishSimulatorEvent`.
- Consumes: `serverBaseUrl` dan `AppEvent`.

- [ ] **Step 1:** Tambahkan test helper response non-JSON, status error, dan body event simulator.
- [ ] **Step 2:** Implementasikan client fetch tervalidasi dengan Zod untuk response status dan event.
- [ ] **Step 3:** Reuse helper error server tanpa membocorkan body raw ke UI.
- [ ] **Step 4:** Jalankan test dan typecheck web.

### Task 7: Halaman Connections

**Files:**
- Create: `apps/web/src/features/connections/ConnectionsPage.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/index.css`

**Interfaces:**
- Consumes: client connections Task 6.
- Produces: halaman status TikTok dengan form connect/disconnect dan polling 2 detik.

- [ ] **Step 1:** Tambahkan navigasi lokal ke halaman Connections dan tandai halaman lain selain Ringkasan/Connections/Simulator sebagai unavailable.
- [ ] **Step 2:** Implementasikan halaman dengan loading, connected, reconnecting, disconnected, error, saved username, dan disable state saat request aktif.
- [ ] **Step 3:** Implementasikan polling yang berhenti saat component unmount dan refresh setelah connect/disconnect.
- [ ] **Step 4:** Tambahkan styling responsif memakai visual system dashboard saat ini.
- [ ] **Step 5:** Jalankan lint dan typecheck web.

### Task 8: Halaman Simulator

**Files:**
- Create: `apps/web/src/features/simulator/SimulatorPage.tsx`
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/lib/events.ts`
- Modify: `apps/web/src/index.css`

**Interfaces:**
- Consumes: `publishSimulatorEvent` dan schema event shared.
- Produces: form chat/gift/follow/share/join/like/viewer count/stream status.

- [ ] **Step 1:** Tambahkan navigasi lokal ke Simulator.
- [ ] **Step 2:** Implementasikan preset per tipe dan bentuk `AppEvent` lengkap dengan UUID browser, timestamp, dan `source: simulator`.
- [ ] **Step 3:** Kirim event melalui API dan tampilkan hasil/error; jangan mutasi state feed lokal.
- [ ] **Step 4:** Perluas `eventLabel` agar semua event baru punya label Bahasa Indonesia.
- [ ] **Step 5:** Jalankan lint, typecheck, dan test web.

### Task 9: Dokumentasi dan verifikasi Fase 2

**Files:**
- Modify: `README.md`
- Modify: `docs/DECISIONS.md`
- Modify: `docs/ARCHITECTURE.md`

- [ ] **Step 1:** Dokumentasikan flow connect, simulator, risiko library tidak resmi, dan titik pergantian signing/API key di masa depan.
- [ ] **Step 2:** Jalankan `bun run lint`, `bun run typecheck`, `bun run test`, dan `bun run build`.
- [ ] **Step 3:** Jalankan smoke server lokal; publish event simulator lalu baca `/api/events` dan pastikan event tersimpan.
- [ ] **Step 4:** Jalankan manual TikTok live bila akun live tersedia; bila tidak, catat verifikasi TikTok asli sebagai blocker manual dan jangan mengklaim sudah lulus.
