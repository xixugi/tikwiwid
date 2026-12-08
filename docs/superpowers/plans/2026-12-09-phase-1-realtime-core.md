# Fase 1 — Core Realtime Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menyelesaikan Fase 1 dengan event bus bertipe, WS dashboard/overlay, SQLite/Drizzle, token overlay, dan realtime feed yang tersimpan.

**Architecture:** Sumber event masuk REST sebagai `AppEvent` tervalidasi, diteruskan ke event bus bertipe, disimpan ke SQLite, lalu dibroadcast ke klien WS berdasarkan kanal. Dashboard menampilkan event real-time dan memuat riwayat awal melalui REST.

**Tech Stack:** Bun, Fastify, ws, Zod, Drizzle ORM, better-sqlite3, Vitest, React.

**Spec:** [rancangan.md](/C:/Users/Advan-Laptop/Documents/app/tikwiwid/rancangan.md)

## Global Constraints

- Server bind ke `127.0.0.1` secara default.
- Semua payload eksternal divalidasi Zod.
- Data event disimpan sebagai payload JSON dan dapat ditarik ulang.
- Dashboard dan overlay memakai kanal WS terpisah.
- Overlay URL memerlukan token yang tersimpan di settings.
- Tidak mengimplementasikan fitur Fase 2+.

## Review Focus

- Event tidak valid ditolak tanpa disimpan atau dibroadcast.
- Reconnect WS memulihkan langganan dashboard dan overlay.
- Event yang dibroadcast tetap tersimpan meski tidak ada klien WS.
- Token overlay salah ditolak untuk kanal overlay.
- Proses restart mempertahankan settings dan event log.

---

### Task 1: Skema event bersama dan test

**Files:**
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/src/index.test.ts`

**Interfaces:**
- Produces: `appEventSchema`, `AppEvent`, `EventSource`.

- [ ] **Step 1:** Tambahkan test Zod untuk event chat valid dan payload chat dengan tipe salah.
- [ ] **Step 2:** Jalankan test dan pastikan gagal karena skema belum ada.
- [ ] **Step 3:** Implementasikan skema base, chat, gift, donation, dan viewer count sebagai union Zod.
- [ ] **Step 4:** Jalankan test dan pastikan lulus.

### Task 2: Event bus, database, dan settings

**Files:**
- Create: `apps/server/src/core/event-bus.ts`
- Create: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/db/index.ts`
- Test: `apps/server/src/core/event-bus.test.ts`

**Interfaces:**
- Produces: `TypedEventBus.publish(event)`, `subscribe(handler)`, `unsubscribe(handler)`.
- Produces: `insertEvent(event)`, `listEvents(limit)`, `getOrCreateSetting(key, create)`.

- [ ] **Step 1:** Tambahkan test bahwa subscriber menerima event persis sekali.
- [ ] **Step 2:** Tambahkan test bahwa event tersimpan dan bisa dibaca kembali.
- [ ] **Step 3:** Implementasikan event bus dan schema Drizzle `events_log`/`settings`.
- [ ] **Step 4:** Jalankan test dan pastikan lulus.

### Task 3: REST publish/list dan WS hub

**Files:**
- Create: `apps/server/src/core/ws-hub.ts`
- Modify: `apps/server/src/index.ts`

**Interfaces:**
- `POST /api/events/publish` menerima `AppEvent`, menyimpan, menerbitkan, dan membroadcast.
- `GET /api/events?limit=50` mengembalikan event terbaru.
- `GET /ws?channel=dashboard|overlay&token=...` membuka WS.

- [ ] **Step 1:** Tambahkan test schema payload publish untuk payload valid dan tidak valid.
- [ ] **Step 2:** Implementasikan route REST dan WS hub.
- [ ] **Step 3:** Pastikan overlay memerlukan token settings yang sama; kanal dashboard tidak memerlukan token.
- [ ] **Step 4:** Jalankan typecheck, lint, test, dan build.

### Task 4: Dashboard realtime feed

**Files:**
- Modify: `apps/web/src/App.tsx`
- Modify: `apps/web/src/index.css`
- Add: `apps/web/src/lib/events.ts`

- [ ] **Step 1:** Tambahkan klien REST/WS yang memuat 50 event awal dan berlangganan dashboard.
- [ ] **Step 2:** Ganti empty state dengan daftar event real-time.
- [ ] **Step 3:** Tampilkan status koneksi WS dan reconnect otomatis.
- [ ] **Step 4:** Jalankan build, lint, typecheck, dan smoke test ketiga endpoint.
