# Donasi masuk untuk Tikwiwid

## Konfigurasi

Buka **Koneksi** dan simpan kunci masing-masing layanan. Kolom kosong saat
halaman dimuat karena API hanya mengirim status. Waktu terakhir diterima
berasal dari penyimpanan transaksi baru oleh server. Retry tidak mengubah waktu ini.
Gunakan kunci terpisah untuk setiap layanan. Variabel lingkungan berikut menjadi
default bila belum ada pengaturan dashboard.

| Akhiran URL | Kunci server | Metode yang diuji lokal |
| --- | --- | --- |
| saweria | SAWERIA_SECRET | Streaming key, Saweria-Callback-Signature |
| trakteer | TRAKTEER_SECRET | X-Webhook-Token, event tip |
| sociabuzz | SOCIABUZZ_SECRET | Relay HMAC eksperimental |
| generic | GENERIC_WEBHOOK_TOKEN | X-Webhook-Token dari pengirim milik sendiri |

Kirim POST JSON ke `/webhooks/donations/<akhiran>` dengan Content-Type
application/json. Batas body 64 KiB. Nominal yang diterima berupa rupiah
bulat positif. Waktu ISO 8601 perlu zona waktu. Token hanya dikirim di header.

### Saweria

[Dokumentasi Saweria](https://saweria.co/docs/webhook) menjelaskan HMAC
SHA-256 dengan streaming key. Server memverifikasi gabungan berurutan
`version`, `id`, `amount_raw`, `donator_name`, dan `donator_email`.
Email hanya digunakan saat verifikasi. Isi pesan dan created_at tidak tercakup
dalam tanda tangan tersebut. Perlakukan pesan sebagai teks pengguna.
Nilai yang ditampilkan adalah amount_raw sebelum potongan.

### Trakteer

[Panduan Trakteer](https://help.trakteer.id/help-center/articles/70/panduan-webhook.md)
menjelaskan token dan payload tip. Tikwiwid membaca transaction_id, supporter_name,
supporter_message, created_at, quantity dan price. Nominal memakai price sebagai
total bruto. Jangan kalikan lagi dengan quantity. Gunakan Send Webhook Test
dan periksa status HTTP sebelum menerima transaksi nyata. Tes tercatat di riwayat.

### SociaBuzz dan kompatibilitas relay

[Panduan SociaBuzz](https://sociabuzz.com/blog/info/tribe-webhook/) menyebut
URL dan token. Format autentikasi langsung belum terverifikasi. Endpoint
sociabuzz hanya diuji dengan relay Tikwiwid yang mengirim transaction_id,
supporter_name, amount, timestamp Unix dalam detik, dan note opsional.
Jangan menganggap endpoint ini kompatibel langsung dengan provider.

Relay lama memakai header `X-<provider>-Signature` berisi HMAC SHA-256 hex
atas byte body asli. Jangan ubah spasi atau urutan JSON setelah menandatangani.
Relay Saweria memakai id, donor_name, amount, currency IDR, created_at dan
message opsional. Relay Trakteer memakai transaction_id, supporter_name,
amount, created_at dan message opsional. **Pengirim Trakteer lama wajib
menambahkan transaction_id**. supporter_id saja tidak membedakan dua pembayaran.
Header resmi memiliki prioritas jika ada. Jangan mencampur metode.

## Uji pengirim generik

Gunakan token acak 16–256 karakter ASCII tanpa spasi. Contoh berikut
mengasumsikan token yang sama sudah disetel di server dan terminal penguji.
Gunakan database uji karena request yang diterima menjadi event nyata.

```sh
curl -i http://127.0.0.1:3000/webhooks/donations/generic \
  -H 'Content-Type: application/json' \
  -H "X-Webhook-Token: $GENERIC_WEBHOOK_TOKEN" \
  --data '{"transaction_id":"demo-001","donor_name":"Ayu","amount":25000,"currency":"IDR","message":"Halo"}'
```

message dan created_at opsional. Tanpa created_at, waktu penerimaan dipakai.
Sumber event generik adalah webhook. ID transaksi harus unik dalam satu sumber.
Kirim ulang contoh di atas untuk memeriksa eventId yang sama dan duplicate true.
Transaksi pertama tetap berlaku walaupun data retry berubah. ID unik tersimpan
selama baris event dipertahankan. Status sukses tidak menjamin setiap klien
WebSocket sedang online. Bila proses mati setelah commit dan sebelum broadcast,
riwayat tetap tersedia dan retry tidak menyiarkan ulang.

| HTTP | Arti |
| --- | --- |
| 200 | Diterima atau sudah diproses |
| 400 | JSON atau field tidak sesuai |
| 401 | Token atau signature salah atau tidak ada |
| 413 / 415 | Body terlalu besar atau tipe konten salah |
| 503 | Kunci layanan belum disetel |
| 500 | Periksa kunci enkripsi lokal dan SQLite |

## Tunnel HTTPS untuk self-hosting

Biarkan server mendengarkan di 127.0.0.1. Gunakan hostname terpisah untuk
webhook. Contoh untuk tunnel Cloudflare lokal yang sudah dibuat dan memiliki
DNS terarah ke tunnel. Sesuaikan UUID, lokasi kredensial dan hostname.
Batasi pola hanya pada provider yang dipakai.

```yaml
tunnel: UUID-TUNNEL
credentials-file: /home/user/.cloudflared/UUID-TUNNEL.json
ingress:
  - hostname: donasi.example.com
    path: ^/webhooks/donations/(saweria|trakteer|sociabuzz|generic)$
    service: http://127.0.0.1:3000
  - service: http_status:404
```

Simpan sebagai ~/.cloudflared/config.yml. Ikuti [panduan ingress Cloudflare](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/configuration-file/).
Validasi sebelum menjalankan tunnel.

```sh
cloudflared tunnel ingress validate
cloudflared tunnel ingress rule https://donasi.example.com/webhooks/donations/saweria
cloudflared tunnel ingress rule https://donasi.example.com/api/connections
cloudflared tunnel run UUID-TUNNEL
```

Path API harus cocok dengan aturan 404. Jangan publikasikan dashboard, /ws,
atau API pengaturan. Masukkan URL HTTPS lengkap pada dashboard provider.
Periksa hasil dengan notifikasi uji, lalu cocokkan nominal dan ID event.
Pengujian repo memakai data sintetis. Tunnel publik dan transaksi provider nyata
belum diuji.
