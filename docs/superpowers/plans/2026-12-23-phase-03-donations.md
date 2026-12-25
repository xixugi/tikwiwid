# Phase 03 — Donasi dan webhook generik

Acuan [roadmap](2026-12-23-self-hosted-implementation-roadmap.md).
Jalur masuk POST /webhooks/donations/:provider. Konfigurasi lewat API Phase 01.

- [x] Tes format resmi Saweria dan Trakteer, HMAC byte asli untuk relay lama,
  token generik, payload salah, token salah dan provider nonaktif.
- [x] Normalisasi Zod ke donation, simpan berdasarkan source dan ID transaksi.
  Uji retry paralel, restart, ID event tetap, satu broadcast dan dua donasi satu pendukung.
- [x] Tambahkan konfigurasi dan status generik, label eksperimental dan panduan
  tunnel HTTPS terbatas pada path webhook.
- [x] Review respons, log, penyimpanan dan status provider. Tes, typecheck,
  build dan smoke test sebelum menilai acceptance.

## Review 23 Desember 2026

148 tes di 18 file lulus, termasuk pemeriksaan format Saweria, tip Trakteer,
byte relay SociaBuzz, token generik dan pemisahan transaksi. Enam pengiriman
paralel menghasilkan satu broadcast WS. Uji Bun dari hasil build sebelum dan
sesudah restart mengembalikan eventId yang sama dan satu baris SQLite.
Token uji generik tidak ditemukan dalam respons atau log smoke test.
Typecheck, build dan pemeriksaan diff lulus.

[Kontrak, referensi dan panduan tunnel](../../../apps/server/docs/DONATIONS.md).
Batas pengujian meliputi fixture lokal, tanpa transaksi provider nyata,
tunnel publik atau pemeriksaan visual UI fase ini. SociaBuzz hanya diuji
sebagai relay HMAC eksperimental. Pengirim Trakteer lama harus menyertakan
transaction_id. Deduplikasi mengikuti umur baris di events_log dan tidak
menjamin pengiriman ulang WS jika server mati setelah commit.
