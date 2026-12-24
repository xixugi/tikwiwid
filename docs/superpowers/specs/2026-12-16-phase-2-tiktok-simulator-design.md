# Fase 2 — TikTok dan Simulator

## Intent dan tujuan

Menambahkan sumber event nyata pertama dan jalur pengujian lokal yang selalu
tersedia. Event TikTok dan event simulator harus melewati normalizer yang sama,
tersimpan di SQLite, dibroadcast ke dashboard, dan tampil dalam format yang sama.

Selesai ketika feed Overview dapat menerima event TikTok LIVE sungguhan dan
event simulator tanpa perbedaan kontrak, status koneksi TikTok jelas, dan gift
streak tidak memicu lebih dari sekali.

## Goals

- Membungkus `tiktok-live-connector` di belakang interface `LiveSource`.
- Menormalisasi event TikTok menjadi `AppEvent` tervalidasi.
- Hanya menerbitkan gift streak saat `repeatEnd === true`; gift non-streakable
  diterbitkan langsung.
- Menyediakan status, connect, dan disconnect melalui API lokal.
- Menyimpan username TikTok terakhir agar konfigurasi bertahan setelah restart.
- Menyediakan retry dengan exponential backoff saat koneksi gagal setelah
  pengguna meminta connect.
- Menambahkan halaman Connections untuk username dan status TikTok.
- Menambahkan halaman Simulator untuk chat, gift, follow, like, share, join,
  viewer count, dan stream status.
- Semua event dari simulator melalui endpoint server, bukan mutasi state browser.

## Non-goals

- OBS, rule, widget, soundboard, TTS, dan donasi bukan bagian Fase 2.
- Tidak menambah router, TanStack Query, Zustand, dnd-kit, atau penyimpanan
  frontend tambahan.
- Tidak mengirim chat keluar ke TikTok.
- Tidak mendukung cookie, OAuth, mobile authenticated connection, atau API key
  Euler pada fase ini. Mode awal memakai koneksi dasar tanpa credential.
- Tidak menjamin ketersediaan library tidak resmi bila TikTok mengubah protokolnya.

## Constraints

- Gunakan `tiktok-live-connector` 2.6.x dan bun workspace yang ada.
- Semua payload eksternal dinormalisasi lalu divalidasi oleh `appEventSchema`.
- Server tetap bind ke `127.0.0.1` secara default.
- Username disimpan dalam settings sebagai konfigurasi non-rahasia.
- UI tetap berbahasa Indonesia, dark mode, dan responsif.
- Event tidak valid, gagal normalisasi, atau gagal disimpan harus menghasilkan
  error eksplisit dan tidak dibroadcast sebagai sukses.
- Satu source hanya boleh punya satu koneksi aktif.
- Disconnect manual membatalkan retry otomatis.

## Kontrak event bersama

`packages/shared` menambahkan event Zod untuk:

- `like`: jumlah like bertambah (`count`).
- `follow`
- `share`
- `join`
- `stream_status`: status `live` atau `ended`.

Chat, gift, dan viewer count yang ada tetap kompatibel. Semua event TikTok
memakai sumber `tiktok`; semua event Simulator memakai sumber `simulator`.

Normalizer menerima payload `unknown`, menghasilkan `AppEvent | null` atau
melempar `Error` terarah. Gift streak yang belum selesai mengembalikan `null`
secara sengaja dan tidak dianggap error.

## Arsitektur backend

### Live source

`LiveSource` memberi boundary minimum:

- `connect(username: string): Promise<void>`
- `disconnect(): Promise<void>`
- `status(): LiveSourceStatus`
- `onEvent(handler): () => void`
- `onStatus(handler): () => void`

Status berisi `state`, `username`, `error`, `nextRetryAt`, dan `connectedAt`.
State: `disconnected`, `connecting`, `connected`, atau `reconnecting`.

`TikTokLiveSource` membuat `TikTokLiveConnection` di dalam modul connector.
Payload library tidak boleh bocor ke route, database, atau event bus.

### Service koneksi

`TikTokConnectionService` mengelola lifecycle satu koneksi:

1. connect menghentikan retry lama dan membuat koneksi baru;
2. status menjadi `connecting`;
3. payload diteruskan ke normalizer;
4. event valid disimpan lalu dipublikasikan dengan pipeline event yang sama
   dengan endpoint publish;
5. kegagalan koneksi atau disconnect tak terduga mengubah status menjadi
   `reconnecting`, lalu retry dengan backoff 1s, 2s, 4s, 8s, maksimum 30s;
6. `disconnect` menetapkan intent manual, membatalkan timer, dan berhenti.

Penyimpanan dan publikasi dipusatkan dalam satu fungsi `ingestEvent` agar API
simulator dan connector tidak memiliki dua jalur persistence.

### Routes

- `GET /api/connections/tiktok`: status saat ini.
- `POST /api/connections/tiktok/connect`: body `{ username }`, validasi username,
  simpan username ke settings, mulai koneksi, respons status.
- `POST /api/connections/tiktok/disconnect`: hentikan koneksi dan respons status.
- `POST /api/simulator/events`: menerima event simulator tervalidasi,
  memaksa/validasi `source: "simulator"`, lalu ingests.

Endpoint publish lama tetap tersedia untuk kompatibilitas Fase 1.

## Normalisasi TikTok

Handler dibagi per event library:

- chat -> user dan `comment`;
- gift -> user dan metadata gift;
- follow, share, member -> event sederhana dengan user;
- like -> user dan jumlah `likeCount`;
- roomUser -> viewer count;
- streamEnd -> `stream_status: ended`.

Data yang tidak stabil dari TikTok tetap boleh disimpan di `raw` untuk debug,
tetapi UI dan rule masa depan hanya bergantung pada field `AppEvent`.

Gift streak diuji untuk repeat belum selesai, repeat selesai dengan total akhir,
dan gift non-streakable.

## Arsitektur frontend

`App.tsx` tetap menjadi shell. Navigasi memakai state page lokal karena hanya
Overview, Connections, dan Simulator yang aktif di Fase 2. Item lain tetap
nonaktif secara visual dan tidak berpura-pura punya halaman.

Komponen baru:

- `features/connections/ConnectionsPage`
- `features/simulator/SimulatorPage`
- `lib/connections`
- `lib/simulator`

Connections menampilkan input username, tombol connect/disconnect, state
berwarna, error dari server, waktu connected, dan tombol refresh status.
Polling status setiap 2 detik cukup; tidak ada kanal WS status baru.

Simulator menyediakan select tipe event, input mengikuti tipe, preset data
realistis, tombol Kirim, status hasil, dan pesan error. Tombol tidak menambahkan
event lokal secara langsung; event muncul di Overview melalui server dan
WebSocket.

## Error dan UX

- Username kosong atau format tidak valid ditolak 400 dengan pesan Indonesia.
- User offline tidak menggagalkan server; status menampilkan error ramah dan
  retry otomatis hanya jika connect masih diminta.
- Error jaringan UI menonaktifkan aksi sementara dan memberi tombol retry.
- Simulator selalu dapat diuji tanpa username TikTok atau live aktif.
- Status connector tidak menampilkan stack trace, payload mentah, API key,
  cookie, atau token.

## Testing

Automated:

- schema untuk semua event baru;
- normalizer chat/gift/follow/share/join/like/viewer/stream end;
- gift streak dan duplikasi repeat end;
- service connect/disconnect dan pembatalan retry;
- endpoint invalid username dan invalid simulator payload;
- helper frontend request status dan simulator.

Manual:

- connect ke akun TikTok yang sedang live dan lihat event di Overview;
- disconnect mematikan koneksi tanpa retry;
- kirim preset simulator dan lihat event masuk realtime serta tersimpan setelah
  restart server;
- putus jaringan saat connected dan lihat backoff/reconnect.

## Approaches considered

1. **Adapter tipis pada `tiktok-live-connector` (dipilih).** Risiko library
   terisolasi dan implementasi tetap kecil.
2. Protokol TikTok langsung. Terlalu besar dan fragile.
3. Hanya simulator. Tidak memenuhi kriteria TikTok asli.

Pilihan 1 sesuai stack rancangan dan menyisakan pengganti connector tanpa
mengubah event core.

## Penerimaan

- Connect route mengubah status menjadi connecting lalu connected saat akun
  live berhasil.
- Disconnect menghasilkan status disconnected tanpa retry baru.
- Event TikTok divalidasi, disimpan, dan muncul di Overview.
- Event simulator memakai jalur API/DB/WS yang sama.
- Gift streak unfinished diabaikan, repeat end diterbitkan sekali.
- Lint, typecheck, test, dan build lulus.

## Calls builder

- Nama field konkret dari payload TypeScript 2.6.0 ditetapkan dari type package
  saat implementasi.
- Error mapping library dirumuskan ramah tanpa mengandalkan class internal
  yang tidak tersedia.
- Retry hanya mencakup koneksi yang diminta pengguna; penyebab stream berakhir
  terlihat sebagai disconnected sampai pengguna menyambung ulang.