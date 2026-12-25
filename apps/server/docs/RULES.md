# Aturan otomatis

Buka **Aturan → Aturan baru**, beri nama dan pilih pemicu. Aturan baru
dinonaktifkan sampai Anda mencentang **Aktif** dan menyimpan. Contoh awal
memerlukan sedikitnya lima Rose. Coba **Jumlah uji** 4 lalu 5 di **Uji aturan**.

- Chat mencari potongan teks. Perintah mencocokkan kata pertama secara utuh.
  Nama gift, chat dan perintah mengabaikan kapitalisasi.
- Semua kondisi gift berlaku bersamaan. Diamond dihitung per unit.
- Donasi menggunakan nominal minimum. Jumlah penonton diperiksa pada setiap
  event yang mencapai atau melampaui ambang.
- Seret aksi atau gunakan panah. Alert menahan antrean selama durasi tampil.
  Teks alert dan OBS mendukung `{name}`, `{message}`, `{gift}`, `{count}` dan `{amount}`.
- Overlay dengan `widget=alert` menerima alert dan nada pendek. Browser dapat
  memblokir suara otomatis. Soundboard dan TTS dijadwalkan pada Fase 8.
- Perubahan aturan OBS memerlukan `API_KEY` server. Dashboard meminta konfirmasi
  saat menyimpan aturan OBS aktif. Hotkey tetap manual. Kegagalan OBS menghentikan
  sisa aksi aturan tersebut. Aksi yang sudah terkirim tidak dapat dibatalkan.

Antrean tunggal mendahulukan prioritas tinggi tanpa memotong pekerjaan aktif.
Prioritas sama mengikuti waktu masuk dan urutan daftar untuk event yang sama.
Mode Lewati mengabaikan pekerjaan ketika sibuk. Maksimum 100 pekerjaan menunggu.
Cooldown dihitung saat masuk antrean, per aturan dan per identitas sumber.
Donasi tanpa ID pengguna memakai nama donatur sehingga nama sama berbagi cooldown.
Restart mengosongkan antrean dan cooldown. Mengubah atau menghapus aturan
membatalkan pekerjaan tertunda milik aturan tersebut.

## API lokal

- GET `/api/rules` mengembalikan rules, status antrean dan header ETag.
- PUT `/api/rules` mengganti seluruh array secara atomik dalam SQLite.
  Gunakan If-Match dari GET untuk mendeteksi perubahan bersamaan (409).
  Kirim Authorization Bearer untuk perubahan aturan OBS. Batas 100 aturan,
  masing-masing 20 aksi. Lihat [skema](../../../packages/shared/src/index.ts).
- POST `/api/rules/test` menerima objek dengan rule dan event simulator.
  Pratinjau satu aturan mengabaikan status aktif, cooldown dan antrean.
  Tidak menulis riwayat atau menjalankan aksi.
- POST `/api/events/publish` hanya menerima sumber simulator. Event masuk riwayat
  dan Event Bus. Hasil rulePreviews menunjukkan kecocokan aturan aktif tanpa
  menjalankan aksi atau mengubah cooldown.

Data formulir lama di feature_rules tetap tersimpan. Buat ulang aturan tersebut
di editor karena format lama tidak mendefinisikan kondisi dan aksi terstruktur.
