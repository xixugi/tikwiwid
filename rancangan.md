# STREAM TOOLKIT — Blueprint untuk AI Agent
 
> Simpan file ini di root repo (atau salin ke `AGENTS.md` / `.github/copilot-instructions.md` / `CLAUDE.md`).
> Agent WAJIB membaca seluruh dokumen ini sebelum menulis kode, lalu mengerjakan per **Fase** secara berurutan.
 
---
 
## 0. Ringkasan Proyek
 
Web tool **pribadi (self-hosted, jalan di localhost)** untuk streaming, mirip TikFinity:
 
- Menerima event live dari **TikTok LIVE** (chat, gift, like, follow, share, join, subscribe).
- Menerima event donasi dari **Saweria** dan platform sejenis (Trakteer, Sociabuzz, dll) lewat sistem adapter.
- Mengontrol **OBS Studio** via obs-websocket (ganti scene, toggle source, ubah teks, trigger hotkey).
- Menyediakan **widget overlay** yang dipasang di OBS sebagai *Browser Source* (alert, chat, goal, leaderboard, dll).
- Punya **rule engine**: "Jika [event] + [kondisi] → jalankan [aksi]".
- Dashboard modern, gelap, rapi, responsif — kesan "produk jadi", bukan prototype.
 
Pengguna: 1 orang (streamer). Tidak perlu multi-tenant atau billing. Prioritas: **stabil, cepat, mudah ditambah fitur**.
 
---
 
## 1. Tech Stack
 
| Bagian | Pilihan | Alasan |
|---|---|---|
| Monorepo | **bun workspaces** | Frontend, backend, dan tipe bersama dalam satu repo |
| Frontend | **Vite + React 18 + TypeScript** | Sesuai permintaan |
| UI | **shadcn/ui + Tailwind CSS** | Sesuai permintaan |
| State/Data | **TanStack Query** + **Zustand** | Server state vs UI/realtime state dipisah |
| Routing | **TanStack Router** atau React Router | Pilih salah satu, konsisten |
| Form | **react-hook-form + zod** | Validasi satu skema untuk FE & BE |
| Animasi | **Framer Motion** | Animasi alert/overlay halus |
| Backend | **Node.js 20+ + Fastify + TypeScript** | `tiktok-live-connector` adalah library Node |
| Realtime | **ws** (WebSocket native) atau **Socket.IO** | Dashboard & overlay subscribe ke event bus |
| Database | **SQLite** via **Drizzle ORM** (`better-sqlite3`) | Zero-setup, cocok untuk tool pribadi |
| TikTok | **tiktok-live-connector** | Library tidak resmi paling umum dipakai |
| OBS | **obs-websocket-js v5** | obs-websocket v5 sudah bawaan OBS 28+ |
| Validasi | **zod** di `packages/shared` | Skema event & config dipakai kedua sisi |
| Logging | **pino** | Log terstruktur |
| Test | **Vitest** (+ Playwright opsional untuk overlay) | |
 
> Jika agent punya alasan kuat mengganti salah satu pilihan di atas, tulis alasannya di `docs/DECISIONS.md` sebelum mengganti.
 
---
 
## 2. Struktur Folder
 
```
stream-toolkit/
├─ apps/
│  ├─ web/                    # Dashboard (Vite + React + shadcn)
│  │  └─ src/
│  │     ├─ app/              # routing, layout, providers
│  │     ├─ features/
│  │     │  ├─ dashboard/     # event feed, status koneksi, statistik
│  │     │  ├─ connections/   # TikTok, OBS, donasi
│  │     │  ├─ rules/         # builder trigger → aksi
│  │     │  ├─ widgets/       # daftar & editor widget
│  │     │  ├─ soundboard/
│  │     │  ├─ simulator/     # kirim event palsu untuk testing
│  │     │  └─ settings/
│  │     ├─ components/ui/    # shadcn
│  │     ├─ lib/              # api client, ws client, utils
│  │     └─ stores/
│  ├─ overlay/                # Entry terpisah untuk Browser Source (ringan, tanpa dashboard)
│  │  └─ src/
│  │     ├─ widgets/          # AlertBox, ChatBox, GoalBar, Leaderboard, ...
│  │     └─ main.tsx          # baca ?widget=...&token=...
│  └─ server/
│     └─ src/
│        ├─ index.ts
│        ├─ core/
│        │  ├─ event-bus.ts   # pub/sub internal bertipe
│        │  ├─ ws-hub.ts      # broadcast ke dashboard & overlay
│        │  └─ queue.ts       # antrian alert (FIFO + prioritas)
│        ├─ connectors/
│        │  ├─ tiktok/
│        │  ├─ obs/
│        │  └─ donations/     # saweria.ts, trakteer.ts, sociabuzz.ts, webhook-generic.ts
│        ├─ rules/            # engine, evaluator, executor aksi
│        ├─ actions/          # obs.*, overlay.*, sound.*, tts.*, http.*
│        ├─ db/               # schema drizzle, migrasi
│        ├─ routes/           # REST API
│        └─ lib/
├─ packages/
│  └─ shared/                 # zod schema, tipe event, konstanta
├─ docs/
│  ├─ DECISIONS.md
│  └─ ARCHITECTURE.md
├─ .env.example
├─ bun-workspace.yaml
└─ README.md
```
 
`apps/overlay` dipisah dari `apps/web` supaya bundle Browser Source kecil, cepat load, dan background **transparan**.
 
---
 
## 3. Arsitektur
 
```
 TikTok LIVE ─┐
 Saweria/etc ─┼─► [Connectors] ─► [Normalizer] ─► [Event Bus] ─┬─► [Rule Engine] ─► [Actions]
 Simulator ───┘                                                │        ├─► OBS (obs-websocket)
                                                               │        ├─► Overlay (WS broadcast)
                                                               │        ├─► Sound / TTS
                                                               │        └─► HTTP webhook keluar
                                                               ├─► [SQLite: log event, statistik]
                                                               └─► [WS Hub] ─► Dashboard (live feed)
```
 
Prinsip:
1. **Semua sumber dinormalisasi** ke satu format `AppEvent` sebelum masuk Event Bus.
2. Connector **tidak tahu** apa-apa tentang rule/aksi. Rule engine hanya subscribe ke Event Bus.
3. Overlay **tidak punya logika bisnis** — hanya menerima perintah (`overlay.show`, `overlay.update`) dan merender.
4. Satu fitur = satu modul; menambah connector/aksi/widget baru tidak boleh mengubah inti.
 
---
 
## 4. Skema Event (di `packages/shared`)
 
```ts
export type EventSource = "tiktok" | "saweria" | "trakteer" | "sociabuzz" | "webhook" | "simulator";
 
export type AppEvent =
  | ChatEvent | GiftEvent | LikeEvent | FollowEvent
  | ShareEvent | JoinEvent | SubscribeEvent | DonationEvent
  | ViewerCountEvent | StreamStatusEvent;
 
interface BaseEvent {
  id: string;            // uuid
  source: EventSource;
  type: string;
  timestamp: number;     // epoch ms
  user?: { id: string; username: string; nickname: string; avatarUrl?: string };
  raw?: unknown;         // payload asli, untuk debug
}
 
export interface GiftEvent extends BaseEvent {
  type: "gift";
  gift: { id: number; name: string; diamondValue: number; imageUrl?: string };
  count: number;         // total kombo akhir
}
 
export interface DonationEvent extends BaseEvent {
  type: "donation";
  amount: number;        // dalam Rupiah
  currency: "IDR";
  message?: string;
  donorName: string;
}
// ...definisikan sisanya dengan zod, export tipe via z.infer
```
 
**Catatan penting TikTok gift:** gift bertipe *streakable* dikirim berkali-Kali selama kombo berjalan. Hanya hitung/trigger aksi ketika kombo **selesai** (`repeatEnd === true`) agar tidak terjadi double-trigger. Gift non-streakable langsung diproses.
 
---
 
## 5. Model Data (Drizzle / SQLite)
 
- `settings` — key/value (port, token overlay, bahasa, dll)
- `connections` — config TikTok username, OBS host/port/password (terenkripsi), config donasi
- `events_log` — id, source, type, payload JSON, timestamp (retensi bisa dibersihkan)
- `rules` — id, name, enabled, trigger JSON, conditions JSON, actions JSON, cooldown_ms, priority
- `widgets` — id, type, name, config JSON, token, created_at
- `sounds` — id, name, file_path, volume
- `stats_session` — total gift, total diamond, total donasi, top gifter (per sesi live)
- `goals` — id, title, target, current, source (diamond | donation | likes | followers)
 
---
 
## 6. Fitur Inti
 
### 6.1 Connectors
 
**TikTok** (`tiktok-live-connector`)
- Input: username TikTok (tanpa `@`).
- Event: chat, gift, like, follow, share, member (join), roomUser (viewer count), subscribe, streamEnd.
- Auto-reconnect dengan exponential backoff; status koneksi tampil di dashboard.
- Handle error "user tidak sedang live" dengan pesan ramah + tombol retry otomatis berkala.
- ⚠️ Library ini **tidak resmi** dan bisa berubah/rusak sewaktu-waktu. Bungkus di balik interface `LiveSource` agar mudah diganti. Cek dokumentasi terbaru library (termasuk kebutuhan signing/API key opsional) sebelum implementasi.
 
**OBS** (`obs-websocket-js`)
- Konfigurasi host/port (default `localhost:4455`) + password.
- Aksi: `SetCurrentProgramScene`, `SetSceneItemEnabled`, `SetInputSettings` (ubah teks), `TriggerHotkeyByName`, `SetSourceFilterEnabled`, mulai/stop record/stream (opsional, beri konfirmasi).
- Ambil daftar scene, source, dan hotkey untuk dropdown di rule builder.
- Auto-reconnect; indikator status di header.
 
**Donasi — Saweria & sejenis** (pola adapter)
```ts
interface DonationProvider {
  id: string;
  start(config: unknown): Promise<void>;
  stop(): Promise<void>;
  onDonation(cb: (e: DonationEvent) => void): void;
}
```
- **Saweria:** agent HARUS **riset dulu** metode integrasi yang tersedia saat ini (webhook resmi jika ada di dashboard Saweria, atau mekanisme stream key/alertbox). Jangan mengarang endpoint. Jika hanya ada metode tidak resmi, tandai jelas sebagai *eksperimental* di UI dan dokumentasi.
- **Trakteer / Sociabuzz / StreamElements:** gunakan webhook jika tersedia.
- **Webhook generik** (`POST /api/webhooks/:providerId` + secret/token) sebagai fallback universal.
- Karena webhook dari luar tidak bisa menembus localhost, sediakan panduan memakai **Cloudflare Tunnel** atau ngrok di `docs/`.
- Selalu sediakan mode **simulator** agar bisa diuji tanpa donasi sungguhan.
 
### 6.2 Rule Engine ("Actions & Events")
 
Bentuk rule:
```
TRIGGER   : gift | chat | like | follow | share | join | subscribe | donation | viewer_milestone | command (!perintah)
KONDISI   : gift.name == "Rose" | gift.diamondValue >= 100 | amount >= 10000 | user.isFollower | kata kunci chat | dll
AKSI (urut, bisa lebih dari satu, dengan delay):
  - overlay.alert       (pilih template, teks, gambar, durasi)
  - sound.play          (dari soundboard)
  - tts.speak           (baca nama + pesan)
  - obs.switchScene
  - obs.toggleSource
  - obs.setText
  - obs.hotkey
  - goal.increment
  - http.request        (webhook keluar)
  - delay               (ms)
COOLDOWN  : global & per-user
PRIORITAS : untuk antrian alert
```
- Disimpan sebagai JSON terstruktur, divalidasi zod.
- UI builder: kartu rule, dropdown trigger, form kondisi dinamis, daftar aksi bisa di-drag untuk mengurutkan (dnd-kit).
- Tombol **"Test rule"** per rule (menjalankan dengan event palsu).
- Aksi dieksekusi lewat **queue** agar alert tidak bertumpuk/tabrakan; dukung mode "antri" atau "skip jika sibuk".
 
### 6.3 Widget Overlay (Browser Source OBS)
 
URL: `http://localhost:<port>/overlay/?widget=<type>&token=<token>` — background **transparan**, ukuran mengikuti canvas OBS.
 
Widget awal:
1. **Alert Box** — gift/follow/donasi dengan animasi, gambar gift, suara, TTS, template bisa diedit.
2. **Chat Box** — tampil chat TikTok (avatar, nama, pesan, emoji), auto-scroll, batasi jumlah pesan.
3. **Goal Bar** — progress diamond/donasi/like/follower, animasi saat naik.
4. **Leaderboard** — top gifter / top donatur sesi ini (atau all-time).
5. **Recent Events / Ticker** — event terakhir berjalan.
6. **Viewer & Like Counter** — angka live.
7. **Gift Combo Display** — kombo gift berjalan.
 
Setiap widget:
- Punya editor di dashboard: warna, font (Google Fonts), ukuran, posisi, animasi masuk/keluar, durasi, **custom CSS**.
- **Live preview** di dashboard (iframe yang memakai URL overlay yang sama) + tombol salin URL.
- Config disimpan di DB dan di-push realtime (ubah di dashboard → overlay berubah tanpa refresh).
- Menangani reconnect WS sendiri (OBS bisa membuka/menutup source kapan saja).
 
### 6.4 Soundboard & TTS
- Upload file audio (mp3/wav/ogg), atur volume, tombol uji coba.
- Audio diputar **di overlay** (Browser Source) supaya ikut tertangkap OBS; sediakan opsi "putar di dashboard" untuk monitoring.
- TTS: mulai dengan **Web Speech API** (bahasa `id-ID`) di overlay; rancang interface agar bisa ditambah provider TTS lain nanti. Sediakan filter kata kasar dan batas panjang teks.
 
### 6.5 Simulator & Debug
- Halaman untuk mengirim event palsu (gift, chat, follow, donasi) dengan form + preset.
- Viewer log event mentah (filter per sumber/tipe), tombol replay event.
- Ini wajib ada sejak Fase 2 — semua fitur lain diuji lewat simulator.
 
### 6.6 Dashboard
- Layout: sidebar kiri, header berisi indikator status (TikTok / OBS / Donasi), command palette (`Ctrl+K`).
- Halaman: **Overview** (live feed + statistik sesi), **Connections**, **Rules**, **Widgets**, **Soundboard**, **Simulator**, **Settings**.
- Dark mode default, aksen warna tegas, animasi halus, skeleton loading, toast untuk feedback.
 
---
 
## 7. Fase Pengerjaan
 
Kerjakan **berurutan**. Jangan lanjut fase berikutnya sebelum kriteria selesai terpenuhi. Setelah tiap fase: jalankan lint + typecheck + test, lalu ringkas perubahan.
 
### Fase 0 — Fondasi
- Inisialisasi bun monorepo, TypeScript strict, ESLint, Prettier.
- Setup `apps/web` (Vite + React + Tailwind + shadcn), `apps/overlay`, `apps/server` (Fastify), `packages/shared`.
- Script root: `bun dev` menjalankan ketiganya paralel.
- `.env.example`, `README.md` dasar.
- ✅ Selesai jika: `bun dev` jalan, dashboard menampilkan halaman kosong dengan layout sidebar, server `/health` merespons.
 
### Fase 1 — Core Realtime
- Event bus bertipe, WS hub (kanal `dashboard` & `overlay`), SQLite + Drizzle + migrasi, tabel `events_log` & `settings`.
- Token overlay (random) disimpan di settings.
- ✅ Selesai jika: event yang di-publish dari server muncul real-time di halaman Overview dan tersimpan di DB.
 
### Fase 2 — TikTok + Simulator
- Connector TikTok di balik interface `LiveSource`, normalizer ke `AppEvent`, handling gift streak.
- Halaman Connections (input username, tombol connect/disconnect, status).
- Halaman Simulator.
- ✅ Selesai jika: live feed menampilkan event dari TikTok sungguhan DAN dari simulator dengan format sama.
 
### Fase 3 — Overlay & Widget Pertama
- Entry `apps/overlay`, auth token, koneksi WS, background transparan.
- Widget: **Alert Box**, **Chat Box**, **Goal Bar**.
- Editor widget + live preview + salin URL.
- Queue alert.
- ✅ Selesai jika: URL overlay dimasukkan ke OBS Browser Source, simulator → alert muncul dengan animasi, tanpa tabrakan antar alert.
 
### Fase 4 — Integrasi OBS
- Koneksi obs-websocket, daftar scene/source/hotkey, aksi OBS dasar.
- Tombol uji manual tiap aksi di UI.
- ✅ Selesai jika: dari dashboard bisa ganti scene, toggle source, dan ubah teks di OBS sungguhan.
 
### Fase 5 — Rule Engine & UI Builder
- Engine (trigger, kondisi, aksi berurutan, cooldown, prioritas), eksekutor aksi, tabel `rules`.
- UI builder + drag-and-drop urutan aksi + tombol test.
- ✅ Selesai jika: rule "Gift Rose ≥ 5 → alert + sound + ganti scene OBS" bekerja end-to-end lewat simulator dan TikTok asli.
 
### Fase 6 — Donasi (Saweria & lainnya)
- Interface `DonationProvider`, webhook generik, adapter Saweria (setelah riset), Trakteer/Sociabuzz jika memungkinkan.
- Trigger `donation` di rule engine, widget Goal mendukung sumber donasi.
- Dokumentasi tunnel (`docs/WEBHOOK-SETUP.md`).
- ✅ Selesai jika: donasi (asli/simulasi) memicu alert + goal naik + tercatat di log.
 
### Fase 7 — Widget Tambahan, Soundboard, TTS
- Leaderboard, Ticker, Counter, Combo.
- Soundboard + upload, TTS (`id-ID`) dengan filter.
- ✅ Selesai jika: semua widget tampil benar di OBS dan bisa dikustomisasi dari dashboard.
 
### Fase 8 — Polish & Distribusi
- Responsif, aksesibilitas dasar, empty state, error boundary, command palette.
- Statistik sesi + riwayat live, export/import config (JSON).
- Satu perintah menjalankan semuanya (`bun start`), build produksi: server melayani statis `web` & `overlay`.
- Opsional: bungkus dengan **Tauri/Electron** atau skrip `.bat` agar bisa dijalankan dengan klik ganda.
- ✅ Selesai jika: fresh clone → `bun i && bun start` → semua fitur utama jalan.
 
---
 
## 8. Aturan untuk Agent
 
**Kualitas kode**
- TypeScript `strict`, tanpa `any` kecuali dengan komentar alasan.
- Semua input eksternal (WS, webhook, REST, payload TikTok) **divalidasi zod**.
- Komponen kecil dan fokus; logika di hook/service, bukan di JSX.
- Tidak ada magic string untuk tipe event/aksi — pakai konstanta dari `packages/shared`.
 
**Keamanan**
- Server bind ke `127.0.0.1` secara default; opsi `HOST` lewat env untuk akses jaringan lokal.
- Overlay & webhook wajib token; bandingkan dengan constant-time compare.
- Password OBS & secret disimpan di `.env`/terenkripsi, **jangan** ke log, **jangan** ke repo.
- Batasi ukuran & tipe file upload; sanitasi teks chat/donasi sebelum dirender (cegah XSS di overlay).
- Rate limit pada endpoint webhook.
 
**Ketahanan**
- Tiap connector: reconnect otomatis, status jelas, tidak boleh membuat proses crash.
- Event handler dibungkus try/catch; satu aksi gagal tidak menghentikan aksi lain.
- Overlay harus pulih sendiri setelah koneksi putus.
 
**UX/UI**
- Gunakan komponen shadcn (Button, Card, Dialog, Tabs, Sheet, Command, Sonner, Form, Select, Switch, Slider, Tooltip).
- Tema gelap default; konsisten spacing dan tipografi; ada loading, empty, dan error state di setiap halaman.
- Teks UI dalam **Bahasa Indonesia** (siapkan struktur i18n sederhana agar bisa menambah bahasa).
 
**Proses**
- Satu fase = satu rangkaian commit kecil dengan pesan jelas (Conventional Commits).
- Tulis test untuk: normalizer event, kondisi rule, queue, validasi skema.
- Update `README.md` dan `docs/` setiap ada fitur yang menambah cara pakai.
- Jika ada keputusan yang ambigu atau butuh riset (mis. integrasi Saweria), **berhenti dan tanyakan/catat di `docs/DECISIONS.md`**, jangan menebak.
 
---
 
## 9. Hal yang Perlu Diwaspadai
 
- **TikTok LIVE connector tidak resmi** → bisa putus saat TikTok mengubah sistem; pakai untuk keperluan pribadi dan pahami risikonya terhadap ketentuan layanan TikTok.
- **Integrasi Saweria** perlu diverifikasi dulu metode yang masih berlaku.
- **Autoplay audio di browser** — di OBS Browser Source umumnya aman, tapi di preview dashboard butuh interaksi pengguna dulu.
- **Performa overlay**: hindari re-render berlebihan, batasi jumlah elemen DOM chat, bersihkan timer/listener saat unmount.
 
---
 
## 10. Prompt Pembuka untuk Agent
 
Tempel ini ke chat agent (Copilot Agent / Claude Code / Cursor / dll):
 
```
Baca STREAM-TOOLKIT-PLAN.md di root repo secara lengkap.
Mulai dari Fase 0. Kerjakan sampai kriteria "Selesai jika" terpenuhi,
jalankan lint, typecheck, dan test, lalu beri ringkasan singkat:
file yang dibuat, cara menjalankan, dan hal yang perlu saya cek manual.
Jangan lanjut ke Fase 1 sebelum saya konfirmasi.
Jika ada keputusan ambigu, catat di docs/DECISIONS.md dan tanyakan ke saya.
```
 
Untuk fase berikutnya cukup: `Lanjut ke Fase N sesuai STREAM-TOOLKIT-PLAN.md.`
 
