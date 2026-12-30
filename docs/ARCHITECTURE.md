# Arsitektur

Workspace menggunakan Bun dan memisahkan empat unit:

- `apps/web`: dashboard Vite/React.
- `apps/overlay`: entry ringan untuk Browser Source OBS.
- `apps/server`: API Fastify, event bus, konektor, dan aksi.
- `packages/shared`: skema serta tipe bersama.

## Alur event

Connector TikTok dan Simulator menghasilkan `AppEvent` tervalidasi. Satu fungsi
`ingestEvent` menyimpan event ke SQLite sebelum menerbitkannya ke event bus.
Event bus membroadcast ke kanal dashboard dan overlay melalui WebSocket hub.

## TikTok

`TikTokLiveSource` adalah adapter tipis untuk `tiktok-live-connector`.
`TikTokConnectionService` memegang intent connect pengguna, status, dan retry.
Payload package tidak keluar dari adapter; normalizer mengubah payload menjadi
kontrak event bersama.

Simulator memanggil endpoint server dengan source `simulator`, sehingga feed
frontend tidak memiliki jalur khusus yang melewati persistence atau event bus.

## Overlay Alert

`AppEvent` tetap masuk ke dashboard sebagai paket event. Untuk overlay, event
yang relevan diubah menjadi `OverlayAlertCommand` tervalidasi dan dimasukkan ke
`AlertQueue`. Queue menyimpan command di memori sampai ada klien overlay yang
terautentikasi, lalu menerbitkan satu `overlay.alert` setiap 5,3 detik.

`WsHub` tetap memvalidasi token pada handshake dan memberi callback ketika klien
overlay berhasil tersambung. Reconnect hanya melanjutkan queue; command aktif
tidak diputar ulang. Renderer overlay hanya memvalidasi paket, merender satu
alert, dan mengatur animasi tampil/hilang tanpa memiliki logika urutan.
