# Phase 3 Alert Box Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menambahkan Alert Box overlay terautentikasi yang menerima event dari server melalui queue FIFO tanpa alert bertumpuk.

**Architecture:** Kontrak perintah overlay berada di `packages/shared`. Server memetakan event yang mendukung alert ke `OverlayAlertCommand`, menampungnya di queue sampai klien overlay tersedia, lalu mengirim perintah berikut hanya setelah durasi alert selesai. Overlay memvalidasi paket WebSocket, reconnect otomatis, dan merender satu alert dengan CSS.

**Tech Stack:** Bun, TypeScript strict, Zod, Fastify, `ws`, React, Vitest, CSS.

**Spec:** `docs/superpowers/specs/2026-12-26-phase-3-alert-box-design.md`

## Global Constraints

- Overlay tidak menyimpan logika bisnis; server menentukan urutan alert.
- Token overlay tidak boleh muncul sebagai data event atau log.
- Kontrak perintah overlay divalidasi oleh skema bersama Zod.
- Queue menghentikan pengiriman saat tidak ada klien overlay dan tidak menduplikasi alert saat koneksi ulang.
- Teks UI Bahasa Indonesia, background overlay transparan, dan tidak menambah router, state manager, atau pustaka animasi.
- Tidak mengerjakan editor widget, Chat Box, Goal Bar, audio, TTS, atau custom CSS.

## Review Focus

- Event masuk saat belum ada klien overlay harus tetap menunggu lalu dikirim tepat satu kali saat klien tersambung.
- Disconnect tepat ketika alert aktif tidak boleh menyebabkan event aktif dikirim ulang ke klien berikutnya.
- Event `viewer_count`, `like`, dan `stream_status` tidak boleh diperlakukan sebagai alert.
- Payload WebSocket dengan command atau event rusak harus diabaikan tanpa membuat overlay crash.
- Timer queue ganda atau durasi invalid tidak boleh membuat queue macet atau mengirim alert berikut sebelum waktunya.

---

### Task 1: Shared overlay command

**Files:**
- Modify: `packages/shared/src/index.ts`
- Modify: `apps/server/src/shared.test.ts`

**Interfaces:**
- Consumes: `appEventSchema`
- Produces: `overlayAlertCommandSchema`, `OverlayAlertCommand`, `overlayPacketSchema`, dan `OverlayPacket`

- [ ] **Step 1: Tambahkan test schema command**

  Uji command valid dengan ID UUID, event chat, dan `durationMs: 5000`; uji
  payload dengan durasi negatif, event rusak, serta tipe paket tidak dikenal
  ditolak.

- [ ] **Step 2: Jalankan test untuk memastikan gagal**

  Run: `bun run --cwd apps/server test -- src/shared.test.ts`

  Expected: FAIL karena simbol schema overlay belum diekspor.

- [ ] **Step 3: Tambahkan schema dan tipe**

  Tambahkan command berbentuk
  `{ type: "alert", id: string UUID, event: AppEvent, durationMs: number }`
  dan packet `{ type: "overlay.alert", command: OverlayAlertCommand }`.
  Batasi `durationMs` ke integer 1000–30000.

- [ ] **Step 4: Verifikasi test dan typecheck**

  Run: `bun run --cwd apps/server test -- src/shared.test.ts` dan
  `bun run --cwd packages/shared typecheck`

  Expected: PASS tanpa error type.

### Task 2: Alert mapping dan FIFO queue

**Files:**
- Create: `apps/server/src/overlay/alert-queue.ts`
- Create: `apps/server/src/overlay/alert-queue.test.ts`

**Interfaces:**
- Consumes: `AppEvent`, `OverlayAlertCommand`
- Produces:
  - `toOverlayAlert(event: AppEvent): OverlayAlertCommand | null`
  - `AlertQueue.enqueue(event: AppEvent): void`
  - `AlertQueue.resume(): void`
  - `AlertQueue.length: number`

- [ ] **Step 1: Tulis test pemetaan event**

  Pastikan `chat`, `gift`, `follow`, `share`, `join`, dan `donation` menghasilkan
  command 5000 ms; pastikan `like`, `viewer_count`, dan `stream_status` null.

- [ ] **Step 2: Tulis test queue dengan fake timers**

  Uji dua alert dikirim urut setelah satu durasi + jeda 300 ms, tidak ada
  pengiriman kedua sebelum timer selesai, queue menunggu bila `deliver`
  mengembalikan 0, dan `resume()` tidak menduplikasi command yang sedang aktif.

- [ ] **Step 3: Jalankan test untuk memastikan gagal**

  Run: `bun run --cwd apps/server test -- src/overlay/alert-queue.test.ts`

  Expected: FAIL karena modul queue belum ada.

- [ ] **Step 4: Implementasikan mapper dan queue**

  `AlertQueue` menerima dependency `deliver(command) => number`,
  `schedule(callback, milliseconds) => handle`, dan
  `cancel(handle)`. Gunakan queue dalam memori. Ambil item dari depan hanya
  setelah deliver berhasil (`count > 0`) dan jangan mengirim ulang item aktif
  saat `resume()` dipanggil berkali-kali.

- [ ] **Step 5: Verifikasi task**

  Run: `bun run --cwd apps/server test -- src/overlay/alert-queue.test.ts` dan
  `bun run --cwd apps/server typecheck`

  Expected: Semua test lulus dan tidak ada error type.

### Task 3: Hubungkan queue ke WebSocket overlay

**Files:**
- Modify: `apps/server/src/core/ws-hub.ts`
- Modify: `apps/server/src/index.ts`
- Test: `apps/server/src/core/ws-hub.test.ts`

**Interfaces:**
- Consumes: `AlertQueue`, `OverlayPacket`, `overlayPacketSchema`
- Produces:
  - `WsHub.broadcastPacket(channel, packet): number`
  - `WsHub.onOverlayConnect(handler): () => void`
  - `WsHub.clientCount(channel): number`

- [ ] **Step 1: Tambahkan test lifecycle overlay**

  Gunakan server HTTP lokal dan dua token berbeda untuk membuktikan koneksi token
  valid masuk ke hitungan, `onOverlayConnect` dipanggil sekali, dan token invalid
  tidak menambah klien atau memicu callback.

- [ ] **Step 2: Jalankan test untuk memastikan area baru belum ada**

  Run: `bun run --cwd apps/server test -- src/core/ws-hub.test.ts`

  Expected: FAIL karena API lifecycle overlay belum tersedia.

- [ ] **Step 3: Generalisasi broadcast tanpa melemahkan kanal dashboard**

  Pertahankan `broadcast(channel, event)` untuk paket event dashboard dan overlay
  yang ada saat ini. Tambahkan `broadcastPacket(channel, packet)` untuk packet
  overlay yang sudah tervalidasi. Kembalikan jumlah socket yang benar-benar
  menerima payload.

- [ ] **Step 4: Sambungkan AlertQueue di startup**

  Buat queue dengan deliver ke kanal overlay. Queue menerima event dari
  `eventBus`; dashboard tetap menerima semua event, sedangkan overlay menerima
  alert command melalui queue. Hapus broadcast langsung event ke overlay agar
  tidak ada jalur alert ganda. Panggil `queue.resume()` setelah koneksi overlay.

- [ ] **Step 5: Verifikasi task**

  Run: `bun run --cwd apps/server test -- src/core/ws-hub.test.ts
  src/overlay/alert-queue.test.ts` dan `bun run --cwd apps/server typecheck`

  Expected: Test lifecycle/token/queue lulus dan typecheck bersih.

### Task 4: Render Alert Box dan reconnect

**Files:**
- Create: `apps/overlay/src/lib/overlay-socket.ts`
- Create: `apps/overlay/src/lib/overlay-socket.test.ts`
- Create: `apps/overlay/src/components/AlertBox.tsx`
- Modify: `apps/overlay/src/main.tsx`
- Modify: `apps/overlay/src/overlay.css`
- Modify: `apps/overlay/package.json`
- Modify: `package.json`

**Interfaces:**
- Consumes: `OverlayPacket`, `OverlayAlertCommand`
- Produces:
  - `parseOverlayPacket(payload: unknown): OverlayPacket | null`
  - `overlayWebSocketUrl(token: string): string`
  - `AlertBox({ command }: { command: OverlayAlertCommand })`

- [ ] **Step 1: Tambahkan test parser dan URL**

  Uji payload overlay valid diterima, JSON rusak dan command rusak mengembalikan
  `null`, serta base URL `http://localhost:3000` berubah menjadi
  `ws://localhost:3000/ws?channel=overlay&token=...` tanpa kehilangan encoding.

- [ ] **Step 2: Tambahkan runner test overlay**

  Tambahkan script `test`, dev dependency `vitest`, dan sertakan workspace
  overlay di root script `test`.

- [ ] **Step 3: Jalankan test untuk memastikan gagal**

  Run: `bun run --cwd apps/overlay test -- src/lib/overlay-socket.test.ts`

  Expected: FAIL karena helper overlay belum ada.

- [ ] **Step 4: Implementasikan koneksi dan Alert Box**

  `parseOverlayPacket` menerima data string dari WebSocket, JSON.parse hanya
  pada jalur itu, dan memakai `overlayPacketSchema.safeParse`. Helper URL
  memakai `VITE_API_BASE_URL`, dengan default `http://127.0.0.1:3000`.
  `main.tsx` menyimpan maksimal satu command aktif; koneksi menampilkan status
  hanya bila token/widget tidak valid. `AlertBox` memberi label Bahasa Indonesia
  untuk setiap tipe event yang didukung, menyembunyikan alert setelah
  `durationMs`, dan memberi animasi enter/exit CSS.

- [ ] **Step 5: Verifikasi task**

  Run: `bun run --cwd apps/overlay test`, `bun run --cwd apps/overlay typecheck`,
  dan `bun run --cwd apps/overlay build`

  Expected: PASS, typecheck bersih, dan bundle overlay berhasil.

### Task 5: Dokumentasi dan verifikasi end-to-end

**Files:**
- Modify: `README.md`
- Modify: `docs/ARCHITECTURE.md`
- Modify: `docs/DECISIONS.md`
- Test: smoke test server + WebSocket overlay

**Interfaces:**
- Consumes: endpoint `/api/simulator/events`, queue, token setting, overlay WebSocket

- [ ] **Step 1: Dokumentasikan flow dan batas fase**

  Jelaskan cara mengambil token overlay dari data lokal saat ini, URL
  `widget=alert&token=...`, queue FIFO, reconnect, dan keterbatasan Chat Box,
  Goal Bar, dan editor yang belum dibuat.

- [ ] **Step 2: Jalankan verifikasi workspace**

  Run: `bun run lint`, `bun run typecheck`, `bun run test`, dan `bun run build`

  Expected: Semua perintah exit code 0.

- [ ] **Step 3: Smoke queue end-to-end**

  Jalankan server, buka WebSocket overlay dengan token valid, kirim dua event
  simulator berurutan, dan catat bahwa dua packet `overlay.alert` tiba berurutan
  dengan jeda `durationMs + 300 ms` dan ID berbeda.

- [ ] **Step 4: Catat blocker manual**

  Bila OBS tidak tersedia, jangan mengklaim rendering Browser Source sudah
  diverifikasi; catat bahwa pemeriksaan visual/animasi dalam OBS tetap manual.
