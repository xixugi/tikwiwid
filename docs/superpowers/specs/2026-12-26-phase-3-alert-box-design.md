# Desain Fase 3: Slice Alert Box

## Tujuan

Memulai Fase 3 dengan satu jalur overlay yang benar-benar dapat dipakai di OBS:
event dari Simulator masuk ke server, diproses melalui antrian alert, lalu tampil
sebagai Alert Box pada halaman overlay yang transparan dan memakai token.

## Sasaran

- Halaman overlay memvalidasi `widget`, membaca token, dan menyambung kembali ke
  kanal WebSocket overlay setelah koneksi terputus.
- Server memiliki queue FIFO untuk alert agar event tidak saling menutupi.
- Event `chat`, `gift`, `follow`, `share`, `join`, dan `donation` dapat berubah
  menjadi alert yang tervalidasi.
- Alert Box menampilkan pengguna/event, animasi masuk/keluar, serta jeda
  antaran yang dapat diuji.
- Simulator menghasilkan alert end-to-end tanpa koneksi TikTok sungguhan.

## Bukan Sasaran

- Editor widget, live preview dashboard, dan tombol salin URL belum dikerjakan.
- Chat Box, Goal Bar, audio, TTS, dan custom CSS belum dikerjakan.
- Tidak menambah router, state manager, atau pustaka animasi.

## Kendala

- Overlay tidak menyimpan logika bisnis; server menentukan urutan alert.
- Token overlay tidak boleh muncul sebagai data event atau log.
- Kontrak perintah overlay divalidasi oleh skema bersama Zod.
- Queue harus menghentikan pengiriman saat tidak ada klien overlay dan tidak
  menduplikasi alert saat koneksi ulang.

## Pendekatan

Tiga opsi dipertimbangkan:

1. Membangun tiga widget sekaligus. Jalurnya lengkap terhadap roadmap, tetapi
   terlalu lebar untuk membuktikan fondasi queue dan runtime overlay.
2. Overlay menerima event langsung tanpa queue. Lebih kecil, tetapi melanggar
   syarat Fase 3 karena alert dapat bertabrakan.
3. **Dipilih:** bangun queue server dan satu Alert Box end-to-end, lalu pakai
   fondasi ini untuk Chat Box dan Goal Bar pada slice berikutnya.

Implementasi memakai React/CSS dan WebSocket yang sudah tersedia. Event ingest
tetap satu-satunya jalur persistence; subscriber queue menerbitkan perintah
overlay terpisah dari `AppEvent`.

## Kriteria Selesai

- Test queue memastikan FIFO, durasi, cancel, dan tidak ada pengiriman ganda.
- Test kontrak perintah overlay menolak payload rusak.
- Server, shared, overlay, dan dashboard lulus lint, typecheck, test, serta build.
- Smoke test membuktikan beberapa event simulator menghasilkan alert berurutan.
- Verifikasi visual aktual di OBS dinilai sebagai pemeriksaan manual tersisa
  bila OBS tidak tersedia.
