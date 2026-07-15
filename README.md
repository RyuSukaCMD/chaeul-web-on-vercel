# ✦ Chaeul Web — Vercel Ready

Copy **100% dari `chaeul-web`** (versi Express), tapi bisa **deploy ke Vercel**
tanpa mengubah logika web. Tetap bisa jalan di **VPS** juga (dual-mode).

## Kenapa versi ini beda?

Di Vercel (serverless), 2 hal yang bikin versi asli gagal — sudah diperbaiki di
sini **tanpa menyentuh route/logic web**:

1. **Filesystem read-only** → dulu `data/*.json` tidak bisa ditulis, jadi
   "bikin license gabisa" (dibuat lalu hilang). **Fix:** `lib/db.js` otomatis
   pakai **Vercel KV / Upstash Redis** bila env tersedia. API `read/write/update`
   tetap **sinkron & sama persis**, jadi semua route tidak diubah.
2. **Tidak ada server persisten** → Express dibungkus 1 serverless function
   (`api/index.js`). App di-`export` dari `server.js`; `app.listen()` hanya
   berjalan di VPS (dilewati saat `process.env.VERCEL`).

Data yang persist: license, user, grup, order, kupon, fishing, history.

## 🚀 Deploy ke Vercel

1. Import repo ini di [vercel.com/new](https://vercel.com/new).
2. Tambahkan **Vercel KV** (Storage → Create → KV) — env `KV_REST_API_URL` &
   `KV_REST_API_TOKEN` otomatis ter-set.
   _(Alternatif: Upstash Redis → set `UPSTASH_REDIS_REST_URL` &
   `UPSTASH_REDIS_REST_TOKEN`.)_
3. Set Environment Variables:
   ```
   ADMIN_TOKEN = token-admin-rahasia
   SYNC_TOKEN  = token-sync-rahasia
   ```
4. Deploy. URL: `https://namamu.vercel.app` — admin di `/admin`.

> Tanpa KV, web tetap deploy & jalan (mode memori, data reset tiap cold start).
> Untuk produksi (license persist), WAJIB pasang KV/Upstash.

## 🖥️ Jalan di VPS (tetap didukung)

```bash
npm install
cp .env.example .env    # isi ADMIN_TOKEN & SYNC_TOKEN
npm start               # http://localhost:3000, pakai data/*.json
```

## 📡 API & Integrasi Bot

Identik dengan `chaeul-web`. Bot cukup arahkan `global.license.apiUrl` ke URL
Vercel. Semua endpoint (`/api/license/verify`, `/api/sync/all`,
`/api/admin/*`, dll) tidak berubah.

> Catatan: live update memakai polling (frontend sudah punya fallback polling).
> SSE tidak streaming di serverless, tapi data live tetap update tiap ~8 detik.

© Chaeul
