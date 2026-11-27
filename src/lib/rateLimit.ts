import { NextRequest, NextResponse } from "next/server";

export interface RateLimitConfig {
  /** معرّف المسار/السياسة */
  keyPrefix: string;
  /** الحد الأقصى للطلبات داخل النافذة الزمنية */
  limit: number;
  /** مدة النافذة الزمنية بالثواني */
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface MemoryBucket {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, MemoryBucket>();
const MAX_MEMORY_ENTRIES = 10_000;

export function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const firstIp = xff.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function pruneMemoryStore(now: number): void {
  if (memoryStore.size < MAX_MEMORY_ENTRIES) return;
  for (const [key, bucket] of memoryStore.entries()) {
    if (bucket.resetAt <= now) {
      memoryStore.delete(key);
    }
  }
  // في حال استمرار الامتلاء، حذف أقدم 20%
  if (memoryStore.size >= MAX_MEMORY_ENTRIES) {
    const toDelete = Math.floor(MAX_MEMORY_ENTRIES * 0.2);
    let deleted = 0;
    for (const key of memoryStore.keys()) {
      memoryStore.delete(key);
      deleted++;
      if (deleted >= toDelete) break;
    }
  }
}

function checkMemoryRateLimit(key: string, limit: number, windowSeconds: number): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  pruneMemoryStore(now);

  const existing = memoryStore.get(key);
  if (!existing || existing.resetAt <= now) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds,
  };
}

async function checkUpstashRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult | null> {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!restUrl || !restToken) return null;

  try {
    // Upstash REST pipeline: INCR key + TTL key
    const res = await fetch(`${restUrl.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["TTL", key],
      ]),
      signal: AbortSignal.timeout(2000),
    });

    if (!res.ok) return null;

    const results = (await res.json()) as Array<{ result?: number }>;
    const count = Number(results?.[0]?.result) || 1;
    let ttl = Number(results?.[1]?.result ?? -1);

    if (ttl < 0) {
      // ضبط مدة انتهاء المفتاح عند أول طلب
      await fetch(`${restUrl.replace(/\/$/, "")}/expire/${encodeURIComponent(key)}/${windowSeconds}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${restToken}` },
        signal: AbortSignal.timeout(1500),
      }).catch(() => {});
      ttl = windowSeconds;
    }

    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterSeconds: Math.max(1, ttl),
    };
  } catch {
    // Fallback ذكي للذاكرة عند تعثر الاتصال بـ Redis
    return null;
  }
}

export async function checkRateLimit(
  req: NextRequest,
  config: RateLimitConfig
): Promise<RateLimitResult> {
  const ip = getClientIp(req);
  const fullKey = `rl:${config.keyPrefix}:${ip}`;

  const upstashResult = await checkUpstashRateLimit(fullKey, config.limit, config.windowSeconds);
  if (upstashResult) return upstashResult;

  return checkMemoryRateLimit(fullKey, config.limit, config.windowSeconds);
}

export function rateLimitExceededResponse(
  retryAfterSeconds: number,
  message = "عدد الطلبات كبير جداً، يرجى الانتظار قليلاً ثم المحاولة مرة أخرى."
): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: {
        "Retry-After": String(Math.max(1, retryAfterSeconds)),
      },
    }
  );
}

export const RATE_LIMITS = {
  adminLogin: { keyPrefix: "admin_login", limit: 5, windowSeconds: 15 * 60 },
  orders: { keyPrefix: "orders", limit: 10, windowSeconds: 5 * 60 },
  couponsValidate: { keyPrefix: "coupons_validate", limit: 20, windowSeconds: 5 * 60 },
  rewards: { keyPrefix: "rewards", limit: 10, windowSeconds: 5 * 60 },
  reviews: { keyPrefix: "reviews", limit: 5, windowSeconds: 10 * 60 },
  ordersTrack: { keyPrefix: "orders_track", limit: 30, windowSeconds: 5 * 60 },
  upload: { keyPrefix: "upload", limit: 20, windowSeconds: 5 * 60 },
} as const;
