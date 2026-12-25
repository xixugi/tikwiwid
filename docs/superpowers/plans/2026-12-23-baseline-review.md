# Tikwiwid — Tinjauan baseline 23 Desember 2026

Acuan urutan adalah [roadmap self-hosted](2026-12-23-self-hosted-implementation-roadmap.md). Penomoran di PHASE2_SUMMARY.md berasal dari rencana lama. Dokumen ini mencatat kondisi sebelum implementasi. [Phase 00](2026-12-23-phase-00-foundation.md) kini selesai dan memuat hasil verifikasi terbaru.

## Hasil pemeriksaan

- Typecheck empat workspace, build dan git diff --check lulus.
- bun run test menghasilkan 114 lulus dan 6 gagal akibat akses localhost diblokir sandbox. Startup ulang di port 3000 gagal bind. Keenam tes webhook lulus terpisah dengan salinan tes yang hanya mengubah alamat ke 127.0.0.1:33981, server Bun dari source, secret uji dan SQLite sementara. Belum ada satu eksekusi standar yang hijau penuh.
- Tes lokal tersebut memakai payload sintetis. Koneksi TikTok LIVE, provider donasi nyata, OBS dan tampilan Browser Source belum diverifikasi.

## Urutan kerja Phase 00

1. **Kontrak migrasi dan startup.** Tambah tes database kosong, database lama tanpa service_transaction_id, dua kali restart dan DATABASE_URL berbeda dari DATA_DIR. Pastikan event dan settings lama tetap terbaca di file yang sama. Saat ini db/index.ts membuka file saat import berdasarkan DATA_DIR, sedangkan db/migrate.ts mengikuti konfigurasi DATABASE_URL. Satukan pembukaan dan penutupan koneksi. Cocokkan lokasi migrasi dengan apps/server/drizzle.config.ts saat menjalankan source maupun dist. Uji kegagalan pembuatan indeks unik tanpa membuang data lama.
2. **Schema.** Tambah tes tabel, indeks dan versi migrasi sebelum mengubah db/schema.ts. Saat ini hanya settings dan events_log didefinisikan di Drizzle. Tambahkan connections, rules, widgets, sounds, stats_session dan goals. Pertahankan settings feature_rules, feature_widgets dan feature_sounds sampai migrasi datanya diuji.
3. **Health.** Uji perubahan jumlah subscriber dan klien ketika subscribe, unsubscribe, connect dan disconnect. Di apps/server/src/index.ts status WS masih statis dan subscriber selalu nol meskipun broadcast terpasang. Uji respons degraded saat komponen gagal dan kondisi normal tanpa klien. Hindari pencatatan query token pada URL upgrade.
4. **Operasional dan review.** Cadangkan SQLite secara konsisten sebelum mengubah pelacakan Git. File DB, WAL, SHM dan .env saat ini terlacak. Aturan ignore saja tidak mengubah pelacakan file lama. Dokumentasikan path, backup dan restart. Buat tes webhook menyalakan server sendiri dengan port dinamis, direktori sementara dan teardown. Jalankan seluruh tes, typecheck, build, startup ulang dan periksa git status.

## Kesiapan fase berikutnya

| Fase | Bukti saat ini dan pekerjaan tersisa |
| --- | --- |
| 01 Connections | Endpoint status dan reconnect ada. Startup belum mendaftarkan adapter ke ConnectorManager. Uji simpan, muat ulang, status offline dan penyembunyian secret lewat API dan UI. |
| 02 TikTok | Adapter tersedia. Buktikan event masuk sekali ke storage dan WS saat reconnect serta saat kombo gift selesai. |
| 03 Donations | Tiga route provider diuji lokal. Verifikasi format resmi, generic webhook dan deduplikasi hingga broadcast. |
| 04 OBS | Adapter tersedia. /api/obs/action masih merespons 501. |
| 05 Rules | Koleksi JSON tersedia. Uji evaluator, prioritas, cooldown dan eksekusi aksi. |
| 06 Overlay | Token dan reconnect tersedia. Overlay belum menangani pesan event. Uji rendering dan otorisasi per widget. |
| 07 Widgets | Mulai dari Goal Bar setelah overlay minimal lulus. |
| 08 Sound dan TTS | Koleksi metadata tersedia. Uji upload, playback dan pencegahan audio ganda. |
| 09 Simulator | Publish manual ada. Shared schema mencakup chat, gift, donation dan viewer count. Perlu perluasan event serta replay bertanda. |
| 10 Dashboard | Feed realtime sudah ada. Cocokkan status dan kontrol dengan kemampuan backend yang sudah teruji. |
| 11 Operasional | Verifikasi instalasi bersih, backup/restore, redaksi log dan shutdown end-to-end. |

Buat dedicated plan Phase 01 setelah empat kelompok pekerjaan Phase 00 lulus review. Gunakan pola yang sama untuk setiap fase berikutnya.
