# Goals Backend Tikwiwid

## Tujuan

Backend Tikwiwid menjadi pusat penerimaan dan pengolahan event live untuk dashboard, overlay OBS, statistik sesi, aturan otomatis, widget, dan soundboard. Sistem perlu menyatukan event dari berbagai sumber, menyimpannya secara andal, lalu menyediakan data dan aksi secara aman melalui API dan kanal realtime.

Dokumen ini menetapkan target backend ke depan. Ini bukan klaim bahwa seluruh fitur di bawah sudah tersedia.

## Fondasi Saat Ini

Server saat ini sudah menyediakan:

- Validasi payload event dengan kontrak bersama untuk chat, gift, donasi, dan jumlah penonton.
- Endpoint untuk memublikasikan event dan membaca riwayat event dengan batas jumlah hasil.
- Penyimpanan lokal SQLite untuk event dan setting.
- Siaran event realtime ke kanal WebSocket dashboard dan overlay; kanal overlay memakai token.
- Health check dasar.

Konektor sumber live, statistik sesi, mesin aturan, dan pengelolaan konfigurasi widget/soundboard masih menjadi target pengembangan.

## Goals

### 1. Satu alur event yang konsisten

- Menerima event dari konektor platform, layanan donasi, webhook, dan simulator.
- Memetakan payload tiap sumber ke kontrak event bersama sebelum masuk ke pemrosesan inti.
- Menolak payload yang tidak valid dengan alasan yang bisa ditindaklanjuti; jangan mengubah kegagalan menjadi sukses.
- Mencegah event yang sama diproses berulang, terutama saat koneksi sumber melakukan retry.
- Menyimpan event yang diterima dan menyediakan riwayat yang dapat dicari berdasarkan waktu, sumber, dan jenis event.
- Menentukan urutan dan batas pengiriman yang konsisten untuk API riwayat dan konsumen realtime.

### 2. Konektor sumber yang dapat dipantau

- Mendukung konektor TikTok LIVE dan penyedia donasi yang menjadi bagian produk, termasuk Saweria, Trakteer, dan Sociabuzz.
- Memisahkan detail autentikasi dan format payload tiap penyedia dari logika event inti.
- Menyediakan status koneksi, waktu aktivitas terakhir, dan error yang jelas untuk setiap konektor.
- Menangani putus-sambung dan retry tanpa menggandakan event atau kehilangan status koneksi.
- Memperlakukan webhook sebagai input yang tervalidasi, dengan autentikasi dan pembatasan yang sesuai untuk tiap integrasi.

### 3. Sesi dan statistik live

- Mengelompokkan event ke dalam sesi live agar ringkasan tidak tercampur antar sesi.
- Menghitung statistik dari event tersimpan, seperti jumlah penonton terakhir/puncak, gift, nilai gift, dan total donasi.
- Menyediakan ringkasan sesi aktif dan riwayat sesi melalui API.
- Menetapkan perilaku saat event terlambat, duplikat, atau datang setelah sesi berakhir.

### 4. Aturan otomatis dan aksi

- Menyediakan konfigurasi aturan yang dapat memilih kondisi berdasarkan jenis, sumber, dan isi event.
- Mendukung aksi yang relevan dengan toolkit, seperti memicu widget atau soundboard.
- Memvalidasi aturan sebelum disimpan dan memberi informasi jika konfigurasi tidak dapat dijalankan.
- Menjalankan aturan secara terisolasi dan terukur agar satu aturan gagal tidak menghentikan pemrosesan event lain.
- Menetapkan pencegahan pemicu berulang dan batas eksekusi untuk menghindari spam atau loop.

### 5. Konfigurasi widget dan soundboard

- Menyediakan API untuk membuat, membaca, memperbarui, dan menghapus konfigurasi widget serta soundboard.
- Memisahkan konfigurasi yang disimpan dari event realtime yang dikirim ke overlay.
- Memvalidasi konfigurasi dan aset sebelum digunakan; error harus menjelaskan bagian yang perlu diperbaiki.
- Menyediakan mekanisme agar perubahan konfigurasi dapat diterapkan tanpa memulai ulang seluruh server.

### 6. Keandalan, keamanan, dan operasional

- Menyediakan pemeriksaan kesehatan dan status kesiapan yang membedakan server aktif dari dependensi yang belum siap.
- Mencatat error konektor, penyimpanan, aturan, dan pengiriman realtime tanpa memasukkan token atau rahasia ke log.
- Membatasi dan mengautentikasi endpoint yang dapat mengubah data atau memicu aksi.
- Menyimpan kredensial integrasi secara lokal dengan perlindungan yang sesuai; jangan menaruh rahasia di payload event atau respons API.
- Menentukan batas ukuran input, durasi penyimpanan, dan kebijakan penghapusan data event.
- Menutup koneksi dan melepas resource dengan tertib saat server berhenti.

## Urutan Prioritas

1. **Keandalan alur event:** kontrak event, deduplikasi, penyimpanan/riwayat yang dapat difilter, dan perilaku siaran realtime saat klien terputus.
2. **Konektor dan status koneksi:** integrasi sumber live/donasi, normalisasi payload, autentikasi, retry, dan status yang terlihat.
3. **Sesi dan statistik:** sesi aktif, agregasi yang dapat diuji, dan riwayat ringkasan.
4. **Rules dan aksi:** konfigurasi aturan yang tervalidasi, eksekusi terisolasi, dan perlindungan dari pemicu berulang.
5. **Konfigurasi widget/soundboard dan operasional:** API konfigurasi, perlindungan kredensial, batas penyimpanan, dan diagnostik.

Keamanan input dan perlindungan rahasia berlaku di setiap tahap, bukan pekerjaan yang ditunda sampai tahap terakhir.

## Kriteria Selesai

Backend dapat dianggap memenuhi goals ini ketika:

- Event dari setiap sumber yang didukung menjadi bentuk event bersama, sementara payload tidak valid ditolak dengan error yang jelas.
- Retry atau event duplikat tidak menggandakan statistik maupun aksi.
- Riwayat dan statistik tetap konsisten setelah server dimulai ulang dan dapat diambil lewat API dengan filter serta batas hasil yang terdokumentasi.
- Status konektor dan error operasional dapat diperiksa tanpa membocorkan kredensial.
- Klien realtime dapat mengetahui koneksi terputus dan melanjutkan konsumsi sesuai perilaku replay/resinkronisasi yang ditetapkan.
- Aturan dan aksi dapat diuji untuk kondisi cocok, tidak cocok, gagal, serta batas pemicu.
- Konfigurasi widget dan soundboard yang tidak valid tidak diterapkan diam-diam.
- Tes otomatis mencakup validasi input, duplikasi, persistensi, koneksi terputus, kegagalan integrasi, dan batas aturan.

## Di Luar Cakupan Dokumen Ini

- Menentukan detail implementasi atau kontrak API final untuk setiap penyedia.
- Menambahkan kode backend, konektor, atau UI.
- Menetapkan dukungan cloud, multi-pengguna, atau deployment publik; produk saat ini berorientasi pada penggunaan lokal.
