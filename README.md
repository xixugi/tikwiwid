# Tikwiwid — Stream Toolkit

Toolkit lokal untuk mengelola event live, widget OBS, rule, soundboard, dan donasi.

## Persiapan

```bash
bun install
cp .env.example .env
bun dev
```

- Dashboard: `http://127.0.0.1:5173`
- Overlay OBS di port 5174. Buka **Widget → Salin URL** dan ikuti [panduan Browser Source](apps/server/docs/OVERLAY.md).
- Server: `http://127.0.0.1:3000`
- Health check: `http://127.0.0.1:3000/health`

URL server yang dipakai dashboard dapat diubah dengan `VITE_API_BASE_URL`.
Nilai default-nya adalah `http://127.0.0.1:3000`.

## Fase 1 — event realtime

- Publish event:
  `POST http://127.0.0.1:3000/api/events/publish`
- Riwayat event:
  `GET http://127.0.0.1:3000/api/events?limit=50`
- Dashboard WS:
  `ws://127.0.0.1:3000/ws?channel=dashboard`
- Overlay WS:
  `ws://127.0.0.1:3000/ws?channel=overlay&widget=alert&token=<overlay_token>`

Payload event chat contoh:

```json
{
  "id": "uuid-valid",
  "source": "simulator",
  "type": "chat",
  "timestamp": 1700000000000,
  "message": "Halo"
}
```

## Database dan pemeriksaan server

Jalankan `bun run dev` dari root. Backend membuat dan memigrasikan
`apps/server/data/tikwiwid.db` saat startup. Untuk memilih file lain, jalankan
`DATABASE_URL="$HOME/tikwiwid/data.db" bun run dev`. Cadangkan database lama
sebelum upgrade. Ikuti [panduan migrasi](apps/server/docs/DATABASE_MIGRATIONS.md)
untuk backup, pemulihan dan penanganan konflik.

`GET /health` menampilkan status SQLite, jumlah klien WebSocket yang diterima,
dan jumlah subscriber Event Bus. Nol klien saat dashboard ditutup adalah normal.
Jalankan `bun run test`, `bun run typecheck` dan `bun run build` dari root.
Tes integrasi membuat server sementara di loopback dengan port otomatis.

## Koneksi

Buka **Koneksi** di dashboard. Simpan username publik TikTok atau host dan
port OBS sebelum menekan **Hubungkan**. Putuskan koneksi untuk mengedit.
Setelah restart, konfigurasi dimuat ulang dan koneksi dijalankan manual.
[TikTok LIVE](apps/server/docs/CONNECTORS.md#1-tiktok-live-connector) memproses
chat, gift final dan perubahan jumlah penonton. Pengujian memakai data simulasi
dan decoder SDK. Koneksi akun nyata belum diverifikasi. Overlay menyediakan
Alert Box dan Chat Box. Untuk [kontrol OBS](apps/server/docs/CONNECTORS.md#2-obs-studio-connector),
tetapkan `API_KEY` di lingkungan backend sebelum startup. Setelah OBS
terhubung, masukkan kunci itu di **Koneksi → Kontrol OBS**. Gunakan kunci
yang berbeda dari kata sandi OBS dan simpan di luar repo.

[Panduan donasi dan tunnel HTTPS](apps/server/docs/DONATIONS.md) memuat cara
mengatur Saweria, Trakteer, relay eksperimental SociaBuzz dan webhook generik.
Status secret dan waktu penerimaan terakhir tersedia di Koneksi. Pengujian
lokal memakai data sintetis. Relay Trakteer kini wajib mengirim transaction_id.

Gunakan server di loopback. Jangan mengekspos API pengelolaan ke internet.
Untuk Vite dengan backend di port khusus, tetapkan `TIKWIWID_BACKEND`
ke URL backend. Proxy meneruskan `/api` dan `/ws`.

**Backup secret** — Jika memakai `ENCRYPTION_KEY`, pertahankan nilai yang sama
di server. Jika kosong, server membuat file `<path-database>.connections.key`
saat menyimpan secret pertama. Cadangkan kunci secara terpisah dan batasi
aksesnya. [Panduan pemulihan](apps/server/docs/DATABASE_MIGRATIONS.md).

### Aturan otomatis

Gunakan **Aturan** untuk menyusun dan menguji aksi overlay dan OBS.
Lihat [panduan aturan, simulator dan API](apps/server/docs/RULES.md).
