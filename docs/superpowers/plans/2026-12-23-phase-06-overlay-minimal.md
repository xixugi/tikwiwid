# Phase 06 — Overlay minimal

- [x] Validasi widget alert dan chat serta token saat membuka WebSocket.
- [x] Sambungkan Alert Box untuk chat, gift, donasi, dan aksi aturan.
- [x] Batasi jumlah pesan Chat Box dan pisahkan simulator dari siaran.
- [x] Simpan konfigurasi di SQLite dan kirim saat terhubung atau berubah.
- [x] Tambahkan pratinjau, salin URL dan pemulihan koneksi otomatis.
- [x] Verifikasi dengan tes integrasi dan browser lokal.

## Hasil 23 Desember 2026

162 tes lulus dalam 22 berkas. Playwright memeriksa pratinjau kedua widget,
penyalinan URL, transparansi, putus dan sambung kembali tanpa refresh,
perubahan ukuran teks tanpa duplikasi, serta kemunculan dan hilangnya
alert donasi fiktif. Pengujian memakai database sementara dan port terpisah.
OBS Studio dan akun siaran nyata belum diuji.

[Panduan Browser Source](../../../apps/server/docs/OVERLAY.md)
