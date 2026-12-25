# Overlay OBS lokal

1. Jalankan `bun run dev` dari root. Buka **Widget** di dashboard.
2. Jika backend memakai `API_KEY`, masukkan kunci di **Buka akses widget**.
   Tanpa kunci, server menerima permintaan URL dan perubahan dari dashboard
   lokal melalui loopback. Pertahankan layanan di komputer lokal.
3. Pilih **Aktif**, atur ukuran dan warna, lalu klik **Simpan**. Alert Box
   menampilkan chat, gift atau donasi terbaru selama 1–60 detik. Aksi alert
   aturan memiliki prioritas selama durasinya. Chat Box menyimpan 1–30 pesan
   terakhir selama koneksi aktif.
4. Gunakan **Pratinjau** untuk mengulang contoh. Pratinjau juga menerima
   event simulator saat terbuka. Event simulator tidak muncul di URL siaran.
5. Klik **Salin URL** dan tempel di properti **Browser Source** OBS pada
   komputer yang sama. Buat satu source untuk setiap widget. Kedua URL
   berisi token overlay yang sama. Jangan bagikan URL atau tangkapan layarnya.

Dashboard boleh ditutup. Backend dan layanan overlay harus tetap hidup.
Untuk mencoba hasil build lokal tanpa dashboard, jalankan `bun run build`,
lalu `bun run start` dan, di terminal terpisah dari folder apps/overlay,
`bunx vite preview --host 127.0.0.1 --port 5174 --strictPort`.
Jika port berubah, sesuaikan VITE_OVERLAY_ORIGIN untuk dashboard dan
TIKWIWID_BACKEND untuk proxy WebSocket overlay sebelum menjalankan Vite.

## Perilaku koneksi

Browser Source hanya menampilkan isi setelah menerima konfigurasi sah.
Tanpa event, saat koneksi terputus atau widget dinonaktifkan, kanvas kosong
dan transparan. Koneksi dicoba ulang setelah 0,5 detik dengan jeda bertambah
hingga 10 detik. Kode 1008 menghentikan percobaan. Salin ulang URL jika
token atau nama widget salah. Pesan yang terlewat tidak diputar ulang.

GET /api/widgets membaca konfigurasi tanpa token. POST /api/widgets/source
mengambil token. PUT /api/widgets/alert dan PUT /api/widgets/chat menerima
konfigurasi lengkap sesuai skema bersama, menyimpan ke SQLite dan mengirim
widget_config ke koneksi widget terkait. Konfigurasi formulir lama
feature_widgets tetap tersimpan dan tidak diimpor otomatis.
