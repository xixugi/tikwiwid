# Phase 02 — TikTok LIVE

Acuan [roadmap](2026-12-23-self-hosted-implementation-roadmap.md).
Gunakan SDK yang terpasang dengan username publik. Jangan meminta kredensial TikTok.

- [x] Buat tes normalisasi chat, gift dan roomUser, termasuk payload rusak dan
  gift streak sebelum repeatEnd. Validasi bentuk SDK dan AppEvent dengan Zod.
- [x] Uji SDK simulasi melalui API koneksi. Tangani offline, streamEnd, putus
  mendadak, reconnect, pembatalan dan callback dari koneksi lama.
- [x] Uji penyimpanan unik sebelum publish ke Event Bus dan WS dashboard serta
  overlay bertoken. Tampilkan status dan event pada UI yang sudah tersedia.
- [x] Jalankan tes, typecheck, build dan review. Catat batas uji akun nyata.

## Review 23 Desember 2026

143 tes dalam 17 file lulus. Typecheck, build, git diff --check dan startup
server dist berhasil. Status awal TikTok disconnected. Empat event valid
tersimpan dan sampai sekali per event pada dua klien WS setelah replay dan
reconnect. Tes memeriksa kombo sebelum dan sesudah repeatEnd, dua representasi
giftType, payload rusak, callback lama, offline, streamEnd, retry terbatas
dan pembatalan manual.

Bukti lokal mencakup serialisasi dan decoding protobuf SDK 0.9.30, API
Fastify, SQLite dan WS. Pengujian memakai transport TikTok simulasi.
Akun LIVE nyata dan tampilan Browser Source di OBS belum diuji. Snapshot
penonton pertama dapat tercatat lagi setelah restart. Riwayat selama
gangguan jaringan tidak dipulihkan dari TikTok. Lihat [catatan connector](../../../apps/server/docs/CONNECTORS.md#1-tiktok-live-connector).
