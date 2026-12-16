# Fase 1 — Desain Frontend Realtime

## Tujuan

Menyelesaikan bagian frontend Fase 1: Overview memuat riwayat event dari server,
menampilkan event baru secara realtime, dan memberi status koneksi yang jelas.

## Ruang lingkup

- Gunakan klien REST dan WebSocket yang sudah tersedia di `apps/web`.
- Validasi pesan WebSocket sebelum dipakai.
- Tampilkan loading, empty, error, connected, dan reconnect state.
- Buat URL server dapat dikonfigurasi tanpa mengubah kode.
- Pastikan dashboard tetap responsif tanpa menambah fitur Fase 2.

## Non-goal

Tidak menambah router, TanStack Query, Zustand, simulator, konektor TikTok,
overlay widget, atau halaman baru.

## Pendekatan

Penyelesaian akan dilakukan di implementasi Fase 1 yang sudah ada. Dashboard
tetap memakai React state karena aliran data ini lokal dan sederhana. Membangun
ulang UI atau menambah library state tidak diperlukan untuk kriteria Fase 1.

## Penerimaan

Dashboard menampilkan hingga 50 event awal, menerima event terbitan baru,
tersambung kembali setelah WebSocket terputus, dan menampilkan kegagalan tanpa
crash. Lint, typecheck, test, dan build harus lulus.
