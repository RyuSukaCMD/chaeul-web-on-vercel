// Wrapper serverless untuk Vercel.
// Membungkus Express app (server.js) apa adanya, + hydrate/flush KV
// agar data (license, user, grup, dll) PERSIST.

import { loadEnv } from "../lib/env.js"
loadEnv()

import app from "../server.js"
import { hydrate, flush, useKV } from "../lib/db.js"

export default async function handler(req, res) {
    // Muat data terbaru dari KV sebelum menangani request (agar konsisten
    // antar-instance serverless). KV GET cepat.
    if (useKV) {
        try {
            await hydrate()
        } catch {}
        // Flush tulisan ke KV setelah response selesai.
        res.on("finish", () => {
            flush().catch(() => {})
        })
    }
    return app(req, res)
}
