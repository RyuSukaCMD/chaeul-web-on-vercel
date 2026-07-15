import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

// ═══════════════════════════════════════════════════════════
//  DB — API read/write/update SINKRON (agar route web TIDAK diubah).
//
//  Dua backend, dipilih otomatis:
//   1. Vercel KV / Upstash Redis (bila env di-set) → data PERSIST.
//      - Cache di memori jadi sumber baca sinkron.
//      - hydrate() memuat dari KV (dipanggil di awal tiap request oleh
//        wrapper serverless api/index.js).
//      - write() update cache + simpan ke KV (async, fire-and-forget).
//   2. File JSON lokal (VPS / dev) → seperti versi asli.
//
//  Env yang didukung (salah satu):
//    KV_REST_API_URL + KV_REST_API_TOKEN            (Vercel KV)
//    UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// ═══════════════════════════════════════════════════════════

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, "..", "data")

const FILES = {
    users: "users.json",
    groups: "groups.json",
    licenses: "licenses.json",
    orders: "orders.json",
    fishing: "fishing.json",
    history: "history.json",
    coupons: "coupons.json"
}
const COLLECTIONS = Object.keys(FILES)

// ─── Deteksi KV/Redis ───
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
export const useKV = !!(KV_URL && KV_TOKEN)

// Cache memori (sumber baca sinkron). key: name → data
const cache = new Map()

// ─── Backend: File (VPS/dev) ───
function ensureDir() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true })
}
function filePath(name) {
    return path.join(DATA_DIR, FILES[name] || name)
}
function fileRead(name, fallback) {
    ensureDir()
    const fp = filePath(name)
    try {
        if (!fs.existsSync(fp)) {
            fs.writeFileSync(fp, JSON.stringify(fallback, null, 2))
            return fallback
        }
        const raw = fs.readFileSync(fp, "utf8")
        return raw ? JSON.parse(raw) : fallback
    } catch {
        return fallback
    }
}
function fileWrite(name, data) {
    ensureDir()
    const fp = filePath(name)
    const tmp = fp + ".tmp"
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
    fs.renameSync(tmp, fp)
}

// ─── Backend: KV/Redis via REST ───
async function kvCmd(cmd) {
    const res = await fetch(KV_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${KV_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(cmd)
    })
    if (!res.ok) throw new Error("KV error " + res.status)
    const data = await res.json()
    return data.result
}
async function kvGet(name) {
    try {
        const raw = await kvCmd(["GET", "chaeul:" + name])
        if (raw == null) return null
        return typeof raw === "string" ? JSON.parse(raw) : raw
    } catch {
        return null
    }
}
async function kvSet(name, data) {
    try {
        await kvCmd(["SET", "chaeul:" + name, JSON.stringify(data)])
    } catch {}
}

/**
 * Muat semua koleksi dari KV ke cache (sekali per request/cold start).
 * Aman dipanggil berkali-kali. No-op bila memakai file backend.
 */
export async function hydrate() {
    if (!useKV) return
    await Promise.all(
        COLLECTIONS.map(async (name) => {
            const val = await kvGet(name)
            cache.set(name, val == null ? [] : val)
        })
    )
    cache.set("__hydrated", true)
}

// ─── API PUBLIK (SINKRON) — dipakai route web tanpa perubahan ───

/** Baca koleksi (array/objek). Sinkron. */
export function read(name, fallback = []) {
    if (useKV) {
        return cache.has(name) ? cache.get(name) : fallback
    }
    // file backend: pakai cache bila ada, else baca file
    if (cache.has(name)) return cache.get(name)
    const val = fileRead(name, fallback)
    cache.set(name, val)
    return val
}

/** Tulis koleksi. Sinkron (KV disimpan async di belakang layar). */
export function write(name, data) {
    cache.set(name, data)
    if (useKV) {
        // fire-and-forget; tidak memblokir response
        kvSet(name, data)
    } else {
        try {
            fileWrite(name, data)
        } catch {}
    }
    return data
}

/** Update koleksi dengan fungsi mutator. Sinkron. */
export function update(name, fn, fallback = []) {
    const data = read(name, fallback)
    const next = fn(data) ?? data
    write(name, next)
    return next
}

/**
 * Pastikan semua write KV sudah terkirim sebelum function serverless mati.
 * Dipanggil wrapper setelah response terkirim.
 */
export async function flush() {
    if (!useKV) return
    await Promise.all(
        COLLECTIONS.filter((n) => cache.has(n)).map((n) => kvSet(n, cache.get(n)))
    )
}

export default { read, write, update, hydrate, flush, useKV, DATA_DIR }
