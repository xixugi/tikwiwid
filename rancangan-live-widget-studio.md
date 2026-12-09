# Rancangan Platform TikTok LIVE Widget & Automation

**Nama proyek sementara:** Live Widget Studio\
**Status dokumen:** Product & Technical Blueprint --- Draft 1\
**Frontend:** React\
**Backend:** Node.js + Express\
**Target:** Platform publik berbasis SaaS dengan paket Free dan Premium

------------------------------------------------------------------------

## 1. Ringkasan Produk

Live Widget Studio adalah platform web untuk membantu kreator TikTok
LIVE membuat, mengatur, dan menampilkan widget interaktif melalui OBS
atau aplikasi streaming lain yang mendukung Browser Source.

Platform ini mengambil inspirasi dari kategori produk seperti TikFinity,
tetapi dikembangkan sebagai produk mandiri dengan fokus pada:

-   Widget dan overlay builder yang mudah dikustomisasi.
-   Automation engine berbasis trigger dan action.
-   Alert untuk gift dan interaksi LIVE.
-   Live chat dan text-to-speech.
-   Leaderboard dan goal tracker.
-   Pengelolaan beberapa scene atau overlay dari satu dashboard.

Target jangka panjangnya adalah menjadi SaaS yang dapat digunakan banyak
streamer. Pengembangan dimulai dengan MVP yang fokus pada satu akun LIVE
per workspace, lalu diperluas setelah fondasi event dan overlay stabil.

## 2. Tujuan dan Prinsip Produk

### Tujuan

1.  Memudahkan streamer membuat overlay tanpa harus menulis kode.
2.  Mengubah event TikTok LIVE menjadi aksi visual atau audio secara
    real-time.
3.  Memberikan kontrol terpusat untuk widget, alert, dan automation.
4.  Menyediakan URL Browser Source yang dapat dipasang di OBS.
5.  Menyediakan layanan Free dan Premium dengan batas penggunaan yang
    jelas.

### Prinsip desain

-   **Realtime-first:** event harus diproses dan dikirim ke overlay
    dengan latensi serendah mungkin.
-   **Configurable:** tampilan dan perilaku widget dapat diatur dari
    dashboard.
-   **Safe by design:** token, kredensial, dan data akun harus
    dilindungi.
-   **Provider-independent:** sumber event TikTok dipisahkan dari engine
    widget agar connector dapat diganti.
-   **Graceful degradation:** jika koneksi LIVE terputus, dashboard
    menampilkan status dan sistem tidak berpura-pura masih menerima
    event.

## 3. Target Pengguna

-   Streamer pemula yang membutuhkan alert dan goal sederhana.
-   Streamer gaming yang ingin menghubungkan gift dengan animasi atau
    mini-game.
-   Kreator yang ingin menampilkan chat, leaderboard, dan TTS.
-   Streamer profesional yang membutuhkan beberapa scene dan automation
    khusus.

## 4. Ruang Lingkup Fitur

### 4.1 Widget & Overlay Builder

Pengguna dapat membuat overlay dan menambahkan komponen widget ke dalam
kanvas.

Fitur: - Membuat, menggandakan, mengubah nama, dan menghapus overlay. -
Mengatur ukuran kanvas, misalnya 1920×1080 atau 1080×1920. - Menambahkan
dan mengatur posisi widget. - Mengubah ukuran, layer, opacity, warna,
font, dan animasi. - Preview perubahan secara langsung. - Menyimpan
konfigurasi dan menerbitkan versi overlay. - Menyediakan URL Browser
Source dengan token akses acak.

Widget awal: - Alert box. - Live chat. - Goal/progress bar. -
Leaderboard. - Event ticker. - Custom text/image. - Widget counter.

Fitur lanjutan: - Drag-and-drop editor. - Preset tema. - Custom CSS
dengan sanitasi dan batasan keamanan. - Import/export konfigurasi. -
Scene dan variasi layout.

### 4.2 Automation Engine

Automation dibuat dari kombinasi **Trigger → Conditions → Actions**.

Contoh: - Trigger: menerima gift. - Condition: gift adalah Rose. -
Action: tampilkan animasi Rose, putar suara, dan tambahkan counter.

Trigger awal: - Follow. - Like. - Share. - Comment. - Gift. - Join. -
LIVE started/ended, jika tersedia dari provider.

Condition awal: - Jenis event. - Nama atau ID gift. - Jumlah gift. -
Username. - Isi komentar atau kata kunci. - Jumlah like. - Nilai minimum
tertentu.

Action awal: - Tampilkan alert. - Putar suara. - Tampilkan teks. -
Tambah atau kurangi counter. - Kirim event ke widget tertentu. -
Jalankan webhook milik pengguna (fitur lanjutan).

Automation harus memiliki prioritas, cooldown, batas frekuensi, dan opsi
mengaktifkan/menonaktifkan rule. Sistem juga perlu mencegah loop
automation yang tidak disengaja.

### 4.3 Gift Alert & Animation

-   Alert berdasarkan jenis gift.
-   Template animasi dan suara.
-   Teks dinamis seperti username dan nama gift.
-   Pengaturan durasi dan volume.
-   Antrean alert agar beberapa event tidak saling menimpa.
-   Opsi menggabungkan event berulang dalam rentang waktu tertentu.

### 4.4 Live Chat & Text-to-Speech

-   Menampilkan komentar LIVE secara real-time.
-   Mengatur jumlah pesan yang terlihat.
-   Filter kata, username, dan spam.
-   Menyorot komentar tertentu.
-   TTS dengan pilihan suara yang tersedia di browser atau layanan yang
    kelak diintegrasikan.
-   Pengaturan volume, bahasa, dan batas panjang pesan.
-   Moderasi dan sanitasi teks sebelum ditampilkan atau dibacakan.

### 4.5 Leaderboard & Goal

Leaderboard: - Top gifters. - Top likers, jika event dan datanya
tersedia. - Top supporters berdasarkan aturan perhitungan yang
transparan. - Reset harian atau manual. - Periode sesi LIVE.

Goal: - Like goal. - Follower goal. - Gift goal. - Target custom. -
Progress bar dan teks dinamis.

Definisi perhitungan harus konsisten. Jangan menyamakan nilai gift
dengan mata uang tertentu tanpa sumber konversi yang sah dan penjelasan
yang jelas.

### 4.6 Dashboard dan Manajemen Akun

-   Registrasi, login, logout, dan reset password.
-   Profil pengguna.
-   Workspace.
-   Koneksi LIVE dan status koneksi.
-   Daftar overlay.
-   Daftar automation.
-   Event log dan riwayat sesi.
-   Pengaturan paket dan kuota.
-   Halaman bantuan dan status layanan.

## 5. Alur Penggunaan Utama

1.  Pengguna membuat akun.
2.  Pengguna masuk ke dashboard.
3.  Pengguna menghubungkan sumber TikTok LIVE melalui metode connector
    yang didukung.
4.  Sistem menampilkan status koneksi.
5.  Pengguna membuat overlay dan menambahkan widget.
6.  Pengguna membuat automation untuk event yang diinginkan.
7.  Pengguna membuka URL Browser Source.
8.  Pengguna memasang URL tersebut di OBS.
9.  Saat LIVE berlangsung, connector menerima event.
10. Backend menormalisasi event, memproses automation, lalu mengirim
    pembaruan melalui WebSocket.
11. Overlay memperbarui tampilan secara real-time.

## 6. Arsitektur Teknologi

### Frontend

-   React.
-   Vite sebagai build tool.
-   TypeScript (direkomendasikan).
-   Tailwind CSS.
-   shadcn/ui.
-   React Router.
-   TanStack Query untuk server state.
-   Zustand atau Context untuk state UI lokal.
-   Socket.IO Client untuk realtime.

### Backend

-   Node.js.
-   Express.
-   TypeScript (direkomendasikan).
-   Socket.IO untuk komunikasi realtime.
-   PostgreSQL sebagai database utama.
-   Prisma sebagai ORM.
-   Redis untuk cache, pub/sub, rate limit, dan antrean jika diperlukan.
-   Zod untuk validasi payload.
-   Pino atau Winston untuk logging.

### Infrastruktur

-   Docker dan Docker Compose untuk lingkungan development.
-   Reverse proxy seperti Nginx atau Caddy.
-   Object storage untuk aset gambar/audio jika dibutuhkan.
-   HTTPS wajib untuk dashboard dan overlay.
-   Monitoring error dan uptime.

### Gambaran arsitektur

``` text
TikTok LIVE
    |
    v
TikTok Connector Adapter
    |
    v
Event Normalizer
    |
    +----------------------+
    |                      |
    v                      v
Event Processor       Event Logger
    |
    v
Automation Engine
    |
    v
Widget State / Actions
    |
    v
Socket.IO Server
    |
    +-------------------------+
    |                         |
    v                         v
React Dashboard          OBS Browser Source
```

Frontend dan backend dipisahkan. React menangani dashboard dan rendering
overlay, sedangkan Express menangani autentikasi, konfigurasi, event,
automation, dan koneksi realtime.

## 7. Integrasi TikTok LIVE

### Strategi connector

Untuk MVP, rencana awal adalah menggunakan library connector komunitas
yang dapat menerima event LIVE, melalui adapter khusus di backend.
Contoh yang dapat dievaluasi adalah TikTok-Live-Connector.

Namun, integrasi ini memiliki risiko: - Bukan jaminan API resmi
TikTok. - Dapat berubah atau berhenti bekerja ketika protokol TikTok
berubah. - Dukungan event dapat berbeda-beda. - Penggunaan harus
ditinjau terhadap ketentuan layanan TikTok dan hukum yang berlaku. -
Jangan meminta atau menyimpan password TikTok pengguna secara
langsung. - Jangan mengklaim dukungan event yang belum diuji.

Buat interface internal agar implementasi connector dapat diganti:

``` ts
interface LiveConnector {
  connect(target: string): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): ConnectorStatus;
  onEvent(handler: (event: NormalizedLiveEvent) => void): void;
}
```

Jika kelak tersedia akses API resmi yang sesuai, buat adapter resmi
tanpa mengubah automation engine dan widget renderer.

### Normalisasi event

Semua sumber event harus diubah menjadi format internal yang konsisten.

Contoh tipe event:

``` ts
type NormalizedLiveEvent =
  | {
      id: string;
      type: "gift";
      username: string;
      giftId?: string;
      giftName?: string;
      repeatCount?: number;
      timestamp: string;
    }
  | {
      id: string;
      type: "comment";
      username: string;
      text: string;
      timestamp: string;
    }
  | {
      id: string;
      type: "like" | "follow" | "share" | "join";
      username: string;
      count?: number;
      timestamp: string;
    };
```

Field aktual bergantung pada kemampuan connector. Simpan metadata
provider secara terbatas untuk debugging, bukan sebagai kontrak
frontend.

## 8. Rancangan Database Awal

Tabel inti yang disarankan:

  Tabel                 Fungsi
  --------------------- ----------------------------------------
  users                 Data akun pengguna
  workspaces            Ruang kerja pengguna
  workspace_members     Keanggotaan workspace (fase lanjutan)
  live_connections      Konfigurasi koneksi LIVE dan statusnya
  overlays              Data overlay
  overlay_widgets       Widget dan konfigurasi tampilannya
  automation_rules      Trigger, condition, dan action
  live_sessions         Sesi LIVE
  live_events           Event yang diterima
  leaderboard_entries   Data leaderboard
  goals                 Target dan progress
  assets                Metadata file gambar/audio
  subscriptions         Paket dan status langganan
  usage_records         Pemakaian kuota

Catatan: - Gunakan UUID sebagai primary key. - Tambahkan `created_at`
dan `updated_at`. - Simpan konfigurasi widget dan rule sebagai JSONB
setelah validasi schema. - Tambahkan indeks pada `workspace_id`,
`session_id`, `event_type`, dan timestamp yang sering dipakai. -
Tentukan kebijakan retensi untuk `live_events`; jangan menyimpan data
mentah selamanya. - Rahasiakan token overlay dan kredensial connector.
Simpan secret dalam bentuk terenkripsi atau gunakan secret manager.

## 9. Rancangan API Express

Prefix API: `/api/v1`

### Authentication

-   `POST /auth/register`
-   `POST /auth/login`
-   `POST /auth/logout`
-   `POST /auth/refresh`
-   `GET /auth/me`

### Workspace

-   `GET /workspaces`
-   `POST /workspaces`
-   `GET /workspaces/:workspaceId`

### Live connection

-   `POST /workspaces/:workspaceId/live/connect`
-   `POST /workspaces/:workspaceId/live/disconnect`
-   `GET /workspaces/:workspaceId/live/status`

### Overlay

-   `GET /workspaces/:workspaceId/overlays`
-   `POST /workspaces/:workspaceId/overlays`
-   `GET /overlays/:overlayId`
-   `PATCH /overlays/:overlayId`
-   `DELETE /overlays/:overlayId`
-   `POST /overlays/:overlayId/publish`
-   `POST /overlays/:overlayId/regenerate-token`

### Widgets

-   `GET /overlays/:overlayId/widgets`
-   `POST /overlays/:overlayId/widgets`
-   `PATCH /widgets/:widgetId`
-   `DELETE /widgets/:widgetId`

### Automation

-   `GET /workspaces/:workspaceId/automations`
-   `POST /workspaces/:workspaceId/automations`
-   `PATCH /automations/:ruleId`
-   `DELETE /automations/:ruleId`
-   `POST /automations/:ruleId/test`

### Goals dan leaderboard

-   `GET /workspaces/:workspaceId/goals`
-   `POST /workspaces/:workspaceId/goals`
-   `PATCH /goals/:goalId`
-   `GET /workspaces/:workspaceId/leaderboard`

Endpoint publik overlay harus menggunakan token khusus dengan izin baca
minimum. Jangan pernah mengekspos endpoint admin atau data akun melalui
URL overlay.

## 10. Komunikasi Realtime

Socket.IO digunakan untuk: - Status koneksi LIVE. - Event LIVE yang
telah dinormalisasi. - Alert dan action automation. - Pembaruan chat. -
Progress goal. - Pembaruan leaderboard.

Contoh nama event internal: - `live:status` - `live:event` -
`overlay:action` - `chat:message` - `goal:update` - `leaderboard:update`

Room harus dibatasi berdasarkan workspace dan overlay yang telah
diotorisasi. Browser Source hanya boleh bergabung ke room overlay
terkait menggunakan token terbatas.

## 11. Struktur Folder yang Disarankan

### Repository

``` text
live-widget-studio/
├── apps/
│   ├── web/
│   │   ├── src/
│   │   │   ├── app/
│   │   │   ├── components/
│   │   │   ├── features/
│   │   │   │   ├── dashboard/
│   │   │   │   ├── overlays/
│   │   │   │   ├── widgets/
│   │   │   │   ├── automations/
│   │   │   │   ├── live/
│   │   │   │   └── settings/
│   │   │   ├── pages/
│   │   │   ├── lib/
│   │   │   └── hooks/
│   │   └── package.json
│   └── api/
│       ├── src/
│       │   ├── config/
│       │   ├── middleware/
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   ├── users/
│       │   │   ├── workspaces/
│       │   │   ├── live/
│       │   │   ├── overlays/
│       │   │   ├── widgets/
│       │   │   ├── automations/
│       │   │   ├── events/
│       │   │   ├── goals/
│       │   │   └── leaderboard/
│       │   ├── realtime/
│       │   ├── providers/
│       │   │   └── tiktok/
│       │   ├── services/
│       │   ├── utils/
│       │   └── server.ts
│       └── package.json
├── packages/
│   └── shared/
│       ├── src/
│       └── package.json
├── docker-compose.yml
└── README.md
```

Overlay renderer dapat dibuat sebagai route khusus di aplikasi React,
misalnya `/overlay/:token`. Route ini harus ringan, tanpa dashboard
navigation, dan hanya mengambil konfigurasi publik yang diperlukan.

## 12. Keamanan dan Keandalan

Hal yang wajib diterapkan sejak awal:

-   Password di-hash dengan algoritma yang sesuai, misalnya Argon2id.
-   Validasi semua input menggunakan schema.
-   Rate limiting pada login, API publik, dan endpoint koneksi.
-   CORS dibatasi ke origin yang diizinkan.
-   Proteksi CSRF bila menggunakan cookie session.
-   Cookie `HttpOnly`, `Secure`, dan `SameSite` sesuai kebutuhan.
-   Token overlay acak, dapat dirotasi, dan memiliki scope terbatas.
-   Secret connector tidak dikirim ke frontend.
-   Sanitasi komentar dan teks untuk mencegah XSS.
-   Batasi ukuran payload, jumlah event, dan frekuensi TTS.
-   Terapkan deduplikasi event berdasarkan ID atau fingerprint.
-   Gunakan reconnect dengan exponential backoff.
-   Catat error tanpa membocorkan token atau data sensitif.
-   Terapkan isolasi data berdasarkan workspace.

Untuk automation dan webhook: - Batasi domain tujuan webhook atau
gunakan allowlist. - Cegah akses ke alamat internal/private network
untuk mengurangi risiko SSRF. - Berikan timeout dan batas ukuran
response. - Terapkan cooldown dan batas eksekusi per rule.

## 13. Model Bisnis Free + Premium

Rancangan awal, angka dan batas berikut masih perlu divalidasi:

  Fitur                Free               Premium
  -------------------- ------------------ -----------------------
  Overlay              Jumlah terbatas    Lebih banyak
  Widget dasar         Ya                 Ya
  Alert dasar          Ya                 Ya
  Automation           Batas rule         Batas lebih tinggi
  Chat & TTS           Batas penggunaan   Kuota lebih besar
  Goal & leaderboard   Dasar              Kustomisasi lanjutan
  Tema                 Tema dasar         Tema premium
  Riwayat event        Retensi pendek     Retensi lebih panjang
  Custom CSS           Tidak / terbatas   Sesuai kebijakan
  Dukungan             Dokumentasi        Prioritas

Jangan menetapkan harga sebelum mengetahui biaya koneksi, bandwidth,
penyimpanan event, dan kebutuhan operasional per streamer.

## 14. Roadmap Pengembangan

### Phase 0 --- Validasi teknis

-   Uji connector TikTok LIVE pada akun uji.
-   Catat event yang benar-benar dapat diterima.
-   Ukur stabilitas koneksi dan latensi.
-   Verifikasi batas penggunaan dan ketentuan platform.
-   Buat prototype event viewer internal.

**Kriteria selesai:** event dasar dapat diterima secara konsisten dalam
pengujian dan status koneksi dapat diketahui.

### Phase 1 --- MVP

-   Registrasi dan login.
-   Dashboard dasar.
-   Satu koneksi LIVE per workspace.
-   Event viewer real-time.
-   Satu overlay dengan URL Browser Source.
-   Alert follow, gift, dan comment jika didukung connector.
-   Pengaturan tampilan alert sederhana.
-   Logging dan status koneksi.

**Kriteria selesai:** pengguna dapat menghubungkan LIVE, melihat event,
dan menampilkan alert di OBS.

### Phase 2 --- Widget dan automation

-   Widget builder.
-   Live chat.
-   Goal tracker.
-   Leaderboard.
-   Trigger-condition-action editor.
-   Cooldown dan antrean alert.
-   Preview overlay.

**Kriteria selesai:** pengguna dapat mengatur beberapa widget dan
automation dari dashboard tanpa mengubah kode.

### Phase 3 --- SaaS

-   Paket Free dan Premium.
-   Billing dan subscription.
-   Kuota serta usage tracking.
-   Pengelolaan beberapa overlay.
-   Template dan preset.
-   Dokumentasi pengguna.
-   Admin panel dan monitoring.

### Phase 4 --- Ekosistem

-   Mini-game interaktif.
-   Plugin/widget SDK.
-   Webhook dan integrasi eksternal.
-   Marketplace template.
-   Team workspace.
-   Adapter provider tambahan jika tersedia dan sesuai ketentuan.

## 15. Prioritas MVP yang Disarankan

Jangan membangun semua fitur sekaligus. Urutan paling aman:

1.  **Connector dan event viewer** --- pastikan data LIVE benar-benar
    masuk.
2.  **Realtime delivery** --- pastikan event sampai ke browser overlay.
3.  **Alert widget** --- buktikan alur end-to-end.
4.  **Overlay configuration** --- simpan dan render konfigurasi dari
    database.
5.  **Automation sederhana** --- satu trigger dan satu atau dua action.
6.  **Authentication dan workspace** --- siapkan penggunaan multi-user.
7.  **Chat, goal, leaderboard, dan TTS** --- lanjutkan setelah fondasi
    stabil.

Risiko terbesar proyek ini bukan React atau Express, melainkan keandalan
dan kepatuhan integrasi event TikTok LIVE. Karena itu, validasi
connector harus menjadi pekerjaan pertama sebelum menginvestasikan
banyak waktu pada editor visual.

## 16. Keputusan Teknis Awal

  Area               Keputusan
  ------------------ ---------------------------------------------------
  Frontend           React + Vite + TypeScript
  UI                 Tailwind CSS + shadcn/ui
  Backend            Node.js + Express + TypeScript
  Database           PostgreSQL
  ORM                Prisma
  Realtime           Socket.IO
  Cache/queue        Redis saat dibutuhkan
  Live integration   Adapter connector komunitas untuk eksperimen awal
  Overlay            React route + OBS Browser Source
  Deployment         Docker
  Produk             SaaS publik
  Monetisasi         Free + Premium

## 17. Hal yang Belum Diputuskan

-   Nama final produk dan domain.
-   Apakah satu pengguna dapat mengelola beberapa akun LIVE.
-   Provider connector yang dipakai setelah pengujian.
-   Apakah TTS memakai browser speech synthesis atau layanan eksternal.
-   Batas kuota Free dan Premium.
-   Penyedia pembayaran.
-   Kebijakan retensi event.
-   Hosting dan estimasi biaya operasional.

------------------------------------------------------------------------

**Kesimpulan:** Bangun fondasi event pipeline dan overlay terlebih
dahulu. React cocok untuk dashboard sekaligus renderer Browser Source,
sementara Express cukup untuk API dan Socket.IO. Dengan connector yang
dipisahkan melalui adapter, sistem tetap bisa dikembangkan atau
mengganti provider tanpa menulis ulang seluruh widget dan automation
engine.
