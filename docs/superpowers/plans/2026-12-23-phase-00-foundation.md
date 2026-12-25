# Phase 0 — Foundation and Observability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membuat fondasi database dan observability tunggal yang aman sebelum fitur connections, rules, widgets, dan connectors dibangun.

**Architecture:** Server akan memiliki satu database initialization path yang dipakai saat startup, schema source of truth di Drizzle, dan migration test yang verifiable. `/health` akan membaca state database dan WS/Event Bus nyata, bukan placeholder statis.

**Tech Stack:** Bun, Fastify, better-sqlite3, Drizzle ORM, ws, Vitest.

**Spec:** [self-hosted roadmap](/Users/centrophone/Documents/tikwiwid/docs/superpowers/plans/2026-12-23-self-hosted-implementation-roadmap.md)

## Global Constraints

- Target tetap self-hosted; jangan menambah SaaS/multi-user/tenant.
- Semua startup dan migration harus dapat dijalankan ulang tanpa merusak settings/events.
- Tidak mencatat sidecar SQLite WAL/SHM sebagai source change saat runtime.
- Tidak menyimpan atau mengembalikan secret pada health/config response.
- Setiap task memiliki test yang lulus dan menyentuh satu tanggung jawab.

## Review Focus

- Fresh database dapat dibuat dan existing database dapat dimigrasi.
- Restart tidak menduplikasi migration atau menghapus settings/events.
- `/health` yang menyatakan healthy benar-benar sesuai database dan WS/Event Bus.
- DB lock/WAL failure mengembalikan status/degraded dan log yang berguna.
- Secret tidak muncul pada health payload atau log startup.
- Runtime sidecar tidak berubah sebagai source diff pada normal test/run.

---

### Task 1: Buat database migration contract

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Modify: `apps/server/src/db/migrate.ts`
- Modify: `apps/server/src/db/index.ts`
- Test: `apps/server/src/db/index.test.ts`
- Test: `apps/server/src/db/migrate.test.ts` (create)

**Interfaces:**
- Consumes: `getConfig().databasePath` and existing `settings/events_log` tables.
- Produces: `initializeDatabase() -> Promise<void>`, `verifySchema(sqlite) -> Promise<void>`, and additive migration for missing columns.

- [x] **Step 1: Add failing tests for fresh database tables and existing events_log missing optional columns.**
  - Test fresh initialization creates `settings` and `events_log`.
  - Test existing `events_log` missing `service_transaction_id` is upgraded additively.

- [x] **Step 2: Run focused db tests and verify they fail for the missing contract.**
  - Run: `cd apps/server && bunx vitest run src/db/index.test.ts src/db/migrate.test.ts`
  - Expected: FAIL for missing migration test/behavior.

- [x] **Step 3: Make `apps/server/src/db/migrate.ts` the startup migration path and remove the duplicate ad-hoc production initialization that conflicts with it.**
  - `apps/server/src/db/index.ts` may open the configured database and create tables only through shared initialization/migration helpers.
  - Preserve settings/events and use additive `ALTER TABLE` only for known missing columns.

- [x] **Step 4: Run focused db tests and verify pass.**
  - Run: `cd apps/server && bunx vitest run src/db/index.test.ts src/db/migrate.test.ts`
  - Expected: PASS.

### Task 2: Tambahkan schema persistence masa depan

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Modify: `apps/server/src/db/migrate.ts`
- Test: `apps/server/src/db/migrate.test.ts`

**Interfaces:**
- Produces: Drizzle tables `connections`, `rules`, `widgets`, `sounds`, `stats_session`, `goals`.
- Each table stores JSON configuration/payload in TEXT where appropriate and required identifiers/timestamps in indexed SQLite columns.

- [x] **Step 1: Add failing schema tests that assert required tables and indexes exist after initialization.**
- [x] **Step 2: Run test and verify missing tables fail.**
- [x] **Step 3: Implement additive tables and indexes in migration/initial schema.**
- [x] **Step 4: Run test and verify pass.**

### Task 3: Implement ws/Event Bus health

**Files:**
- Modify: `apps/server/src/core/ws-hub.ts`
- Modify: `apps/server/src/core/event-bus.ts`
- Modify: `apps/server/src/index.ts`
- Test: `apps/server/src/core/ws-hub.test.ts` (create or existing)
- Test: `apps/server/src/core/event-bus.test.ts`

**Interfaces:**
- Produces: `WsHub.getHealth() -> { healthy: boolean; connectedClients: number }`.
- Produces: `TypedEventBus.getSubscriberCount() -> number`.
- `/health.services.event_bus.subscribers` reads actual subscriber count.

- [x] **Step 1: Add failing tests for connected WS health and subscriber count.**
- [x] **Step 2: Run tests and verify fail due missing health methods.**
- [x] **Step 3: Implement health methods and wire `/health` to database check and live component state.**
- [x] **Step 4: Run tests and verify pass.**

### Task 4: Remove runtime sidecars from source diff and document startup

**Files:**
- Modify: `.gitignore`
- Modify: `README.md`
- Modify: `apps/server/docs/DATABASE_MIGRATIONS.md`

- [x] **Step 1: Add ignore rules for `*.db-wal`, `*.db-shm`, and local `*.db-journal` sidecars.**
- [x] **Step 2: Document fresh setup, existing DB migration, backup, and runtime db location.**
- [x] **Step 3: Run `git diff --check`, typecheck, relevant test suite, and build.**
- [x] **Step 4: Confirm normal server start/test run does not introduce tracked sidecar source changes.**

## Review akhir 23 Desember 2026

Phase 00 selesai. Semua 128 tes di 14 file, typecheck, build dan pemeriksaan diff lulus.
Startup dari source dan restart dari dist diuji pada salinan database lama.
Keduanya melaporkan healthy, satu subscriber dan nol klien saat idle.
SQLite quick_check menghasilkan ok dan hanya ada satu catatan foundation_v1.
Perbandingan snapshot awal dan hasil migrasi tidak menemukan event atau setting awal yang hilang.

Migrasi otomatis hanya mendukung definisi sederhana yang dipakai Phase 00.
Konflik indeks dan duplikat lama menghentikan startup tanpa menghapus data.
Lihat [panduan database](../../../apps/server/docs/DATABASE_MIGRATIONS.md).
Tahap berikutnya adalah penyusunan rencana Phase 01 Connections.
