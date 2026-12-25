# Tikwiwid Self-Hosted Implementation Roadmap

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Each numbered phase below becomes one independent implementation plan and must be completed/reviewed before the next phase starts.

**Goal:** Menyelesaikan platform self-hosted satu subsystem pada satu waktu, dengan setiap fase menghasilkan perilaku yang dapat diuji dan tidak memblokir pekerjaan fase berikutnya.

**Architecture:** Pertahankan arsitektur self-hosted yang ada: React/Vite dashboard dan overlay terpisah, Fastify/Bun backend, Event Bus bertipe, ws hub, SQLite/Drizzle, dan shared Zod schemas. Setiap fase menambah satu responsibility boundary, dimulai dari persistence dan observability lalu rule/connector/widget, bukan membangun seluruh aplikasi sekaligus.

**Tech Stack:** Bun workspaces, React 19, Vite, TypeScript, Fastify, ws, Zod, SQLite/Drizzle, OBS WebSocket, tiktok-live-connector, Vitest.

**Spec:** [rancangan.md](/Users/centrophone/Documents/tikwiwid/rancangan.md)

## Global Constraints

- Target adalah tool pribadi self-hosted; jangan menjadikan SaaS/multi-user/tenant sebagai prioritas.
- Semua payload eksternal dan konfigurasi user tetap divalidasi.
- Jangan mengklaim connector/provider sebagai didukung tanpa bukti pengujian atau status dokumentasi yang jelas.
- Jangan menyimpan secret atau password TikTok; password OBS ditangani sesuai mekanisme koneksi OBS dan tidak dikirim ke frontend bila tidak perlu.
- Setiap fase memiliki test, typecheck/build yang relevan, dan status risiko/known limitation.
- Jangan pindah ke fase berikutnya jika acceptance fase saat ini gagal.

## Review Focus

- Payload tidak valid ditolak sebelum disimpan/dibroadcast.
- Koneksi putus/reconnect tidak menimbulkan duplicate event atau aksi ganda.
- Secret tidak bocor ke API, log, atau frontend.
- Pengguna dapat membatalkan atau menghentikan aksi berisiko.
- State restart/persistence tetap konsisten.
- Overlay menerima update hanya untuk widget/token yang sah.

---

## Urutan Pengerjaan

### Fase 0 — Baseline, database, dan observability

**Selesai dan ditinjau 23 Desember 2026.** [Hasil verifikasi Phase 00](2026-12-23-phase-00-foundation.md#review-akhir-23-desember-2026)

**Tujuan:** Membuat fondasi yang aman untuk semua fase berikutnya.

**Deliverables:**
- Konsolidasi database runtime agar db/index dan migrasi memakai satu sumber schema.
- Tabel Drizzle untuk connections, rules, widgets, sounds, stats_session, goals, dan migration version yang diperlukan.
- Migrasi/restart test yang dapat dijalankan dari repo.
- Health check database/WS/event bus nyata.
- Hapus placeholder health yang masih mengembalikan status statis.
- Pastikan sidecar SQLite tidak tercatat sebagai source change saat runtime.

**Acceptance:**
- Fresh database dan existing database dapat mulai/migrasi tanpa kehilangan event/settings.
- `/health` mencerminkan health komponen nyata.
- Test migration, startup ulang, dan database path lulus.

**Dedicated plan:** `2026-12-23-phase-00-foundation.md`

### Fase 1 — Connections dan konfigurasi UI

**Selesai dan ditinjau 23 Desember 2026.** [Hasil verifikasi Phase 01](2026-12-23-phase-01-connections.md#review-23-desember-2026)

**Tujuan:** Membuat satu UI untuk mengelola koneksi dan menampilkan status nyata.

**Deliverables:**
- API read/update untuk TikTok, OBS, dan donation provider.
- UI koneksi dashboard: form, status, connect/disconnect/reconnect.
- Secret disimpan aman dan respons API tidak mengembalikan nilai rahasia.
- Validasi Zod pada backend dan form.

**Acceptance:**
- Konfigurasi dapat disimpan dan dimuat ulang.
- Status tidak berpura-pura terhubung saat connector offline.
- Secret tidak muncul di response/log/browser network response.

**Dedicated plan:** `2026-12-23-phase-01-connections.md`

### Fase 2 — TikTok connector end-to-end

**Selesai dengan verifikasi lokal 23 Desember 2026.** [Review dan batas uji Phase 02](2026-12-23-phase-02-tiktok.md#review-23-desember-2026). Akun LIVE nyata belum diuji.

**Tujuan:** Menghubungkan sumber TikTok LIVE nyata ke Event Bus dengan status yang jujur.

**Deliverables:**
- UI connect/disconnect/status TikTok.
- Normalizer untuk event yang benar-benar diuji.
- Penanganan live tidak aktif, live ended, reconnect, dan error user.
- Gift streakable diproses hanya pada kondisi kombo selesai.
- Jangan menambahkan klaim dukungan event yang belum teruji.

**Acceptance:**
- Event valid dari connector masuk ke database dan dashboard/overlay.
- Reconnect dan disconnect tidak menghasilkan duplicate yang tidak disengaja.
- Koneksi nyata/divergence dicatat sebagai known limitation.

**Dedicated plan:** `2026-12-23-phase-02-tiktok.md`

### Fase 3 — Donation providers dan generic webhook

**Selesai dengan verifikasi lokal 23 Desember 2026.** [Hasil dan batas pengujian Phase 03](2026-12-23-phase-03-donations.md#review-23-desember-2026). SociaBuzz masih berupa relay eksperimental.

**Tujuan:** Menyediakan inbound donation yang aman dan dapat diuji.

**Deliverables:**
- Konfigurasi dan status Saweria/Trakteer/Sociabuzz.
- Verifikasi metode resmi/non-resmi berdasarkan riset saat implementasi.
- Generic webhook dengan secret/token.
- Idempotency service transaction yang konsisten.
- Dokumentasi tunnel untuk self-hosted.

**Acceptance:**
- Signature/token salah ditolak.
- Retry tidak membuat event duplikat.
- Payload provider tervalidasi.
- Provider eksperimental ditandai dengan jelas di UI/dokumentasi.

**Dedicated plan:** `2026-12-23-phase-03-donations.md`

### Fase 4 — OBS connector end-to-end

**Selesai dengan verifikasi lokal 23 Desember 2026.** [Review Phase 04](2026-12-23-phase-04-obs.md#review-23-desember-2026). Pengujian memakai server OBS simulasi.

**Tujuan:** Menawarkan aksi OBS nyata melalui API/UI dan menghindari 501 placeholder.

**Deliverables:**
- Endpoint connector OBS untuk status, scene, source, hotkey, dan action.
- Aksi aman untuk switch scene, toggle source/filter, set text, hotkey.
- Konfirmasi untuk record/stream jika disertakan.
- UI koneksi dan dropdown OBS.

**Acceptance:**
- OBS tidak terhubung menghasilkan error eksplisit.
- Aksi terautentikasi dan tervalidasi.
- Aksi berisiko memerlukan konfirmasi.
- Pengujian dengan OBS nyata atau test double terpisah.

**Dedicated plan:** `2026-12-23-phase-04-obs.md`

### Fase 5 — Rule engine

**Selesai dengan verifikasi lokal 23 Desember 2026.** Lihat
[hasil Fase 05](2026-12-23-phase-05-rules.md) dan
[panduan aturan](../../../apps/server/docs/RULES.md).

**Tujuan:** Memproses Trigger → Conditions → Actions secara deterministik.

**Deliverables:**
- Schema rules JSON terstruktur dan Zod.
- Trigger/condition evaluator.
- Cooldown global/per-user, prioritas, delay.
- Executor/actions, queue, antri/skip.
- Test rule dengan event simulator.
- Persistence rules dan UI rule builder minimal.

**Acceptance:**
- Rule yang tidak cocok tidak menjalankan aksi.
- Cooldown dan urutan aksi bekerja deterministik.
- Test rule tidak mengirim aksi berbahaya ke produksi kecuali dikonfirmasi.

**Dedicated plan:** `2026-12-23-phase-05-rules.md`

### Fase 6 — Overlay minimal

**Selesai dengan verifikasi lokal 23 Desember 2026.** Lihat
[hasil Fase 06](2026-12-23-phase-06-overlay-minimal.md) dan
[panduan Browser Source](../../../apps/server/docs/OVERLAY.md).

**Tujuan:** Menjadikan overlay ringkas berfungsi sebagai Browser Source sebelum menambah banyak widget.

**Deliverables:**
- Alert box Chat/gift/donation yang menerima event WS.
- Chat box dan token enforcement.
- Reconnect overlay.
- URL Browser Source yang dapat disalin.
- Widget config read/push minimal.

**Acceptance:**
- Overlay hanya merender widget/token yang sah.
- Putus/reconnect WS memulihkan stream update.
- Browser Source transparan dan tidak membutuhkan dashboard.

**Dedicated plan:** `2026-12-23-phase-06-overlay-minimal.md`

### Fase 7 — Widget suite

**Tujuan:** Menambah widget utama satu per satu di atas overlay minimal.

Urutan: Goal Bar → Leaderboard → Recent Events/Ticker → Viewer/Like Counter → Gift Combo.

**Deliverables:**
- Editor per widget minimal.
- Live preview.
- Config persistence dan realtime update.
- Custom CSS hanya setelah sanitasi/batasan ditentukan.

**Acceptance:**
- Setiap widget diuji mandiri.
- Update config tanpa refresh overlay.
- Perhitungan leaderboard/goal transparan dan konsisten.

**Dedicated plan:** `2026-12-23-phase-07-widgets.md`

### Fase 8 — Soundboard dan TTS

**Tujuan:** Menyediakan audio yang diputar di overlay dan TTS dasar.

**Deliverables:**
- Upload/validasi MP3/WAV/OGG.
- Penyimpanan aset lokal dan volume.
- Play in overlay/dashboard.
- Web Speech API TTS dengan batas teks/filter kata.

**Acceptance:**
- Format/ukuran tidak sah ditolak.
- Audio tidak diputar ganda pada reconnect.
- TTS gagal dengan pesan yang jelas.

**Dedicated plan:** `2026-12-23-phase-08-sound-tts.md`

### Fase 9 — Simulator dan debug

**Tujuan:** Menjadikan pengujian fitur lokal tanpa provider nyata.

**Deliverables:**
- Simulator untuk chat/gift/donation/follow/share/join/subscribe/viewer.
- Preset dan replay raw event.
- Filter source/type, detail raw, dan replay.
- Test rule dan widget menggunakan simulator.

**Acceptance:**
- Event simulator melewati jalur produksi yang sama (validasi, bus, storage, broadcast).
- Replay tidak mengubah history asal tanpa ditandai.

**Dedicated plan:** `2026-12-23-phase-09-simulator-debug.md`

### Fase 10 — Dashboard production polish

**Tujuan:** Menyatukan fitur ke dashboard yang dapat dipakai.

**Deliverables:**
- Ringkasan status nyata dan statistik sesi.
- Command palette Ctrl+K.
- Pengaturan dashboard.
- Responsif dan error/loading/empty states.
- Hapus nav kontrol yang belum berfungsi atau tandai disabled.

**Acceptance:**
- Alur utama dapat diselesaikan dari dashboard.
- Tidak ada kontrol aktif yang hanya placeholder.
- Dashboard membedakan disconnected/degraded/error.

**Dedicated plan:** `2026-12-23-phase-10-dashboard.md`

### Fase 11 — Security, packaging, dan runbook

**Tujuan:** Membuat instalasi/operasi self-hosted aman dan dapat diulang.

**Deliverables:**
- Secret handling dan credential redaction.
- Backup/restore dan cleanup events.
- `.env.example`, Docker/self-hosted runbook, troubleshooting.
- Dokumentasi tunnel, OBS, dan provider.
- End-to-end smoke test untuk alur utama.

**Acceptance:**
- Fresh setup dapat mengikuti README sampai dashboard + overlay.
- Secret tidak ada di git/log.
- Backup/restore dan graceful shutdown teruji.

**Dedicated plan:** `2026-12-23-phase-11-security-operations.md`

---

## Aturan Eksekusi

1. Pilih satu fase paling atas yang belum selesai.
2. Buat dedicated plan fase tersebut dengan task TDD, interfaces, dan self-review.
3. Implementasikan dedicated plan satu task pada satu waktu.
4. Jalankan test/typecheck/build dan review perubahan.
5. Baru pindah ke fase berikutnya setelah acceptance terpenuhi.

Jika prioritas berubah, urutan dapat diubah tetapi dependencies tetap: Foundation → Connections/OBS/TikTok/Donations → Rules → Overlay → Widgets/Sound → Dashboard/Security.

