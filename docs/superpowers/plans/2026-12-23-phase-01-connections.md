# Phase 01 — Koneksi dan konfigurasi

Target self-hosted mengikuti [roadmap](2026-12-23-self-hosted-implementation-roadmap.md).
Satu konfigurasi per layanan. TikTok hanya menerima username. OBS memakai host,
port dan password opsional. Webhook donasi memakai secret per provider.

- [x] Tulis tes kontrak GET /api/connections dan PUT /api/connections/:id.
  Tolak field asing, pertahankan secret yang tidak diubah dan uji muat ulang.
  Pakai Zod bersama serta simpan payload di tabel connections.
- [x] Uji POST /api/connectors/:type/{connect,disconnect,reconnect} memakai
  konektor pengganti. Gunakan status adapter aktual dan tangani koneksi gagal.
  Pakai konfigurasi aktif untuk webhook dan uji pergantian secret.
- [x] Ganti placeholder Koneksi dan Ringkasan. Uji validasi, simpan, muat ulang,
  status offline dan penanganan error. Jangan kirim balik secret ke browser.
- [x] Review respons dan log, jalankan tes, typecheck, build serta smoke test.
  Catat batas pengujian sebelum pindah ke Phase 02.

## Review 23 Desember 2026

135 tes dalam 15 file lulus. Typecheck, build empat workspace dan git diff
--check lulus. Formulir diuji melalui preview Vite dengan database sementara.
Username tidak valid ditolak. Username valid, port OBS dan secret Saweria
tersimpan melewati reload dan restart server hasil build. Secret uji tidak
ditemukan dalam respons konfigurasi atau log server yang diperiksa.

- GET /api/connections mengembalikan daftar koneksi, state dan hasSecret.
- PUT /api/connections/:id memakai schema Zod bersama. Field secret hanya
  diterima untuk OBS dan provider donasi. Nilai null menghapusnya.
- Aksi manual TikTok dan OBS menggunakan POST /api/connectors/:type/connect,
  disconnect atau reconnect. Konflik mengembalikan 409 dan koneksi gagal 502.
- Status webhook hanya menunjukkan ketersediaan secret. Verifikasi provider
  nyata dijadwalkan pada Phase 03. Pengujian Saweria memakai payload sintetis.
- OBS diuji dengan server WebSocket JSON lokal serta port offline. OBS Studio
  nyata dan TikTok LIVE belum diuji. Event mentah adapter belum diteruskan ke
  Event Bus sampai normalisasi Phase 02. Pengiriman webhook tetap aktif.
- API pengelolaan ditujukan untuk loopback. Lihat [penyimpanan kunci](../../../apps/server/docs/DATABASE_MIGRATIONS.md#kunci-koneksi-phase-01)
  sebelum mencadangkan atau memulihkan database.
