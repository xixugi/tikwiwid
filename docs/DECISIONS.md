# Keputusan Arsitektur

## Fondasi

- Fase 0 memakai Vite terpisah untuk dashboard dan overlay, serta Fastify untuk server.
- Server hanya melayani `/health` dan statis produksi; logika realtime dan database ditambahkan pada fase berikutnya.
- SQLite/Drizzle ditunda sampai Fase 1 sesuai urutan rancangan.

## Fase 2

- TikTok memakai `tiktok-live-connector` 2.6.x di balik boundary `LiveSource`.
- Mode koneksi awal tidak memakai cookie, OAuth, atau API key Euler.
- `processInitialData` dimatikan agar reconnect tidak memutar ulang riwayat lama
  ke event bus.
- Simulator mengirim event ke server, bukan langsung ke state frontend.
- Navigasi Fase 2 memakai state lokal karena hanya tiga halaman aktif; router
  ditunda sampai halaman lebih banyak membutuhkan URL dan deep link.
