/**
 * Cache layer — KOMIKU
 * Menggunakan Upstash Redis jika UPSTASH_REDIS_REST_URL tersedia,
 * fallback ke in-memory cache jika tidak ada.
 */

import { Redis } from "@upstash/redis"

export const TTL = {
  genres:       3600 * 6,
  series:       3600 * 2,
  chapters:     60 * 10,
  home:         60 * 5,
  seriesDetail: 3600,
} as const

// ── Upstash Redis client ──────────────────────────────────────────────────────
let redis: Redis | null = null

if (
  process.env.UPSTASH_REDIS_REST_URL &&
  process.env.UPSTASH_REDIS_REST_TOKEN
) {
  redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  })
}

// ── In-memory fallback ────────────────────────────────────────────────────────
const memCache = new Map<string, { value: string; exp: number }>()

function memGet(key: string): string | null {
  const entry = memCache.get(key)
  if (!entry) return null
  if (Date.now() > entry.exp) { memCache.delete(key); return null }
  return entry.value
}

function memSet(key: string, value: string, ttlSec: number) {
  if (memCache.size > 500) {
    const now = Date.now()
    for (const [k, v] of memCache) { if (now > v.exp) memCache.delete(k) }
  }
  memCache.set(key, { value, exp: Date.now() + ttlSec * 1000 })
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (redis) {
    try {
      const raw = await redis.get<string>(key)
      if (raw === null || raw === undefined) return null
      // Upstash bisa return object langsung jika sudah JSON
      if (typeof raw === "object") return raw as T
      return JSON.parse(raw) as T
    } catch (e) {
      console.error("[Redis] cacheGet error:", e)
    }
  }
  const raw = memGet(key)
  return raw ? (JSON.parse(raw) as T) : null
}

export async function cacheSet<T>(key: string, value: T, ttl: number): Promise<void> {
  if (redis) {
    try {
      await redis.set(key, JSON.stringify(value), { ex: ttl })
      return
    } catch (e) {
      console.error("[Redis] cacheSet error:", e)
    }
  }
  memSet(key, JSON.stringify(value), ttl)
}

export async function cacheDel(key: string): Promise<void> {
  if (redis) {
    try {
      await redis.del(key)
      return
    } catch (e) {
      console.error("[Redis] cacheDel error:", e)
    }
  }
  memCache.delete(key)
}

export async function cached<T>(key: string, ttl: number, fetcher: () => Promise<T>): Promise<T> {
  const hit = await cacheGet<T>(key)
  if (hit !== null) return hit
  const data = await fetcher()
  await cacheSet(key, data, ttl)
  return data
}
