# Tikwiwid — Stream Toolkit

Toolkit lokal untuk mengelola event live, widget OBS, rule, soundboard, dan donasi.

## Persiapan

```bash
bun install
cp .env.example .env
bun dev
```

- Dashboard: `http://127.0.0.1:5173`
- Overlay: `http://127.0.0.1:5174/overlay`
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
  `ws://127.0.0.1:3000/ws?channel=overlay&token=<overlay_token>`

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

Setelah server dan dashboard berjalan, publish payload di atas dengan UUID baru.
Event akan masuk ke riwayat SQLite dan tampil di Overview secara realtime. Jika
WebSocket terputus, dashboard mencoba tersambung kembali dan tetap menampilkan
event yang sudah dimuat.

## Fase 2 — TikTok dan Simulator

Buka halaman **Koneksi**, masukkan username TikTok tanpa `@`, lalu klik
**Hubungkan**. Akun harus sedang live. Koneksi berulang memakai exponential
backoff dengan jeda maksimum 30 detik. Disconnect manual menghentikan retry.

Halaman **Simulator** dapat mengirim chat, gift, follow, share, join, like,
jumlah penonton, dan status live tanpa akun TikTok. Event simulator dan TikTok
melewati normalisasi, validasi, SQLite, event bus, dan WebSocket yang sama.

Integrasi memakai `tiktok-live-connector` 2.6.x. Library tersebut tidak resmi dan
dapat berhenti bekerja bila TikTok mengubah sistemnya. Fase ini sengaja tidak
menerima cookie TikTok, OAuth, atau API key signing dari frontend.

## Fase 3 — Alert Box overlay

Alert Box memakai URL:

```text
http://127.0.0.1:5174/?widget=alert&token=<overlay_token>
```

Token dibuat sekali dan disimpan sebagai setting `overlay_token` di
`apps/server/data/tikwiwid.db`. Jalankan overlay dengan token yang sama agar
koneksi WebSocket kanal overlay lolos autentikasi.

Event Simulator `chat`, `gift`, `follow`, `share`, `join`, dan `donation` masuk
ke queue FIFO server. Queue menahan event ketika belum ada Browser Source yang
tersambung dan hanya mengirim alert berikutnya setelah alert aktif selesai.
Koneksi overlay putus/tersambung ulang tidak mengirim ulang alert yang sedang
aktif.

Slice ini belum mencakup Chat Box, Goal Bar, editor widget, live preview,
custom CSS, audio, atau TTS. Rendering visual langsung di OBS tetap perlu
pemeriksaan manual dengan Browser Source berukuran canvas OBS.
