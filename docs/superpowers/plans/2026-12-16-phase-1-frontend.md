# Fase 1 Frontend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyelesaikan Overview Fase 1 agar memuat, menerima, dan menampilkan event realtime secara aman dengan status koneksi dan error yang jelas.

**Architecture:** `apps/web` memakai helper klien untuk REST, URL WebSocket, dan validasi paket. Komponen Overview mengelola state feed dan koneksi sederhana tanpa menambah store atau router, sementara CSS mempertahankan layout responsif yang sudah ada.

**Tech Stack:** React, TypeScript strict, Vite environment variables, Zod schema dari `@tikwiwid/shared`, Vitest, CSS.

**Spec:** `docs/superpowers/specs/2026-12-16-phase-1-frontend-design.md`

## Global Constraints

- Gunakan implementasi dan komponen yang sudah ada; jangan menambah router, TanStack Query, Zustand, atau fitur Fase 2.
- Semua payload event eksternal harus divalidasi dengan `appEventSchema`.
- Server default tetap `http://127.0.0.1:3000`; konfigurasi frontend memakai `VITE_API_BASE_URL`.
- Teks UI tetap Bahasa Indonesia.
- Preserve event lama saat koneksi realtime gagal bila riwayat berhasil dimuat.

## Review Focus

- Respons REST non-JSON atau status gagal harus menghasilkan error yang terlihat, bukan crash.
- Paket WebSocket rusak atau tipe event asing harus diabaikan tanpa memutus UI.
- Event duplikat setelah reconnect tidak boleh muncul dua kali.
- Event baru harus dipotong pada maksimum 50 item.
- URL HTTP dan HTTPS harus menghasilkan `ws` dan `wss` yang sesuai.

---

### Task 1: Klien event tervalidasi

**Files:**
- Modify: `apps/web/src/lib/events.ts`
- Test: `apps/web/src/lib/events.test.ts`
- Modify: `apps/web/package.json`
- Modify: `.env.example`

**Interfaces:**
- Consumes: `appEventSchema` dari `@tikwiwid/shared`, base URL konfigurasi.
- Produces: `fetchEvents(limit)`, `parseEventPacket(input)`, `dashboardWebSocketUrl(baseUrl)`.

- [ ] **Step 1:** Tambahkan test untuk `parseEventPacket` dengan event valid, JSON invalid, dan event invalid.
- [ ] **Step 2:** Tambahkan test untuk konversi URL HTTP ke `ws` dan HTTPS ke `wss`, termasuk path `/api`.
- [ ] **Step 3:** Jalankan test web dan pastikan gagal karena helper belum tersedia.
- [ ] **Step 4:** Implementasikan validasi response riwayat, parser paket, deduplikasi identifier siap pakai, dan URL WS berbasis `VITE_API_BASE_URL`.
- [ ] **Step 5:** Jalankan test dan pastikan semua test lulus.

### Task 2: State realtime Overview

**Files:**
- Modify: `apps/web/src/App.tsx`

**Interfaces:**
- Consumes: helper dan parser dari Task 1.
- Produces: Overview dengan state `loading`, `historyError`, status WebSocket, feed maksimum 50, serta reconnect otomatis.

- [ ] **Step 1:** Pindahkan setup REST/WS ke alur effect yang memeriksa hasil validasi dan abort/cleanup dengan benar.
- [ ] **Step 2:** Tampilkan loading state saat riwayat dimuat, error state saat REST gagal, empty state setelah sukses tanpa event, dan feed saat ada data.
- [ ] **Step 3:** Tambahkan label koneksi `Menghubungkan`, `Terhubung`, `Menghubungkan kembali`, dan error status tanpa mengganti feed lama.
- [ ] **Step 4:** Jalankan typecheck web untuk memastikan state dan cleanup type-safe.

### Task 3: Responsif, dokumentasi, dan verifikasi fase

**Files:**
- Modify: `apps/web/src/index.css`
- Modify: `README.md`

- [ ] **Step 1:** Tambahkan styling untuk loading, error, reconnect, focus-visible, dan feed di layar sempit.
- [ ] **Step 2:** Dokumentasikan `VITE_API_BASE_URL` dan cara memverifikasi publish event ke dashboard.
- [ ] **Step 3:** Jalankan `bun run lint`, `bun run typecheck`, `bun run test`, dan `bun run build`.
- [ ] **Step 4:** Jalankan server dan frontend, publish satu event valid, lalu pastikan event tampil dan halaman tidak crash.
