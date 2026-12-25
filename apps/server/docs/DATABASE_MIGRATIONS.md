# SQLite dan migrasi Phase 00

## Instalasi dan lokasi

Dari root jalankan `bun install`, siapkan `.env` dari `.env.example` bila belum ada,
kemudian jalankan `bun run dev`. Untuk hasil build gunakan `bun run build` lalu
`bun run start`. Pastikan direktori database dapat ditulis dan mendukung WAL.

Server memilih `DATABASE_URL` sebagai path file SQLite, kemudian
`DATA_DIR/tikwiwid.db` jika variabel pertama kosong. Default `DATA_DIR` adalah
`data` relatif terhadap direktori kerja proses server. Skrip root menjalankan
backend dari `apps/server`. Gunakan path absolut bila menjalankan entry point langsung.

## Cadangkan sebelum memperbarui

Jalankan dari root dengan SQLite CLI. Sesuaikan db untuk lokasi khusus.
Hentikan proses watch sebelum mengedit server agar migrasi tidak terpicu otomatis.
Simpan salinan di luar repo karena database dapat berisi token dan riwayat pengguna.

```sh
umask 077
db=apps/server/data/tikwiwid.db
backup="$HOME/tikwiwid-$(date +%Y%m%d-%H%M%S).db"
sqlite3 -readonly "$db" ".backup '$backup'" && sqlite3 "$backup" 'PRAGMA quick_check;'
```

Pastikan hasilnya `ok`. Perintah backup SQLite menyertakan transaksi yang sudah
commit di WAL. Menyalin file utama saja ketika WAL aktif bisa kehilangan data.

Untuk pemulihan, hentikan semua proses yang mengakses database, simpan salinan
kondisi terkini, lalu gunakan file baru agar sidecar lama tidak ikut terbaca.

```sh
restored="$HOME/tikwiwid-restored-$(date +%Y%m%d-%H%M%S).db"
sqlite3 "$backup" ".backup '$restored'" && DATABASE_URL="$restored" bun run dev
```

Periksa riwayat dan pengaturan lalu tetapkan DATABASE_URL yang sama untuk startup berikutnya.

## Kontrak startup

`src/db/migrate.ts` membaca definisi tabel Drizzle dari `src/db/schema.ts`.
Satu transaksi membuat tabel dan indeks yang belum ada, menambahkan kolom
opsional yang dikenal, memverifikasi schema dan mencatat `foundation_v1` sekali.
Riwayat migrasi lama tetap ada. Startup menjalankan proses ini otomatis.
Skrip Drizzle Kit terpisah dan tidak diperlukan untuk upgrade ini.

Enam tabel baru memakai id, payload JSON, created_at dan updated_at dalam milidetik.
Nilai feature_rules, feature_widgets dan feature_sounds tetap di settings.
Migrasi saat ini menangani kolom TEXT/INTEGER sederhana dan indeks kolom.
Perubahan tipe, nama kolom atau constraint kompleks memerlukan migrasi khusus.

Jika ada kolom wajib yang hilang atau transaksi donasi duplikat menghalangi
indeks unik, startup gagal dan perubahan schema dibatalkan. Periksa salinan
database sebelum memperbaiki konflik. Jangan menghapus WAL atau SHM secara manual.

## Verifikasi

- Jalankan `bun run test` dari root. Tes memakai database sementara dan port lokal dinamis.
- Panggil `curl -fsS http://127.0.0.1:3000/health` dan periksa field status JSON.
  SQLite yang terkunci, WAL tidak aktif, hub bermasalah atau nol subscriber
  menghasilkan degraded. Setelah lock lepas, ulangi pemeriksaan.
- Sesudah restart jalankan `sqlite3 "$db" "SELECT count(*) FROM drizzle_migrations WHERE name='foundation_v1';"`.
  Hasil yang diharapkan adalah 1.

## Kunci koneksi Phase 01

Payload tabel connections menggunakan AES-256-GCM untuk secret yang disimpan
melalui dashboard. Pilih satu sumber kunci sejak awal dan pertahankan ketika
memindahkan database. Gunakan ENCRYPTION_KEY acak berentropi tinggi di lingkungan
server, atau simpan file lokal `$db.connections.key` yang dibuat dengan mode 0600.
Backup SQLite tidak menyertakan file kunci. Simpan salinan kunci terpisah dari
backup database dan jangan masukkan ke Git. Saat memulihkan ke path baru,
pasang salinan kunci sebagai `$restored.connections.key` dengan izin 0600
sebelum menjalankan server. Jika kunci hilang, masukkan ulang secret yang terdampak.

Konfigurasi lingkungan menjadi default hingga diganti. PUT tanpa field secret
mempertahankan secret sebelumnya untuk endpoint yang sama. Nilai null menghapusnya
dan menonaktifkan fallback secret lingkungan. Perubahan host atau port OBS
membutuhkan pengisian ulang kata sandi bila OBS memerlukannya.
