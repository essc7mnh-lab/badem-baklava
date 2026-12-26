import crypto from "crypto";
import type { NextRequest } from "next/server";
import { normalizeSaPhone } from "@/lib/phoneUtils";

export const VIP_CUSTOMER_COOKIE = "badem_vip_customer";
export const VIP_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // سنة كاملة

interface VipCookiePayload {
  phone: string;
  iat: number;
  exp: number;
}

function getVipCookieSecret(): string | null {
  const dedicated = process.env.VIP_COOKIE_SECRET?.trim();
  if (dedicated && dedicated.length >= 32) {
    return dedicated;
  }
  const fallback = process.env.ADMIN_SESSION_SECRET?.trim();
  if (fallback && fallback.length >= 32) {
    return `vip_customer_v1:${fallback}`;
  }
  return null;
}

function signPayload(payloadB64: string, secret: string): Buffer {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest();
}

function toBase64Url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Buffer | null {
  try {
    const padded =
      input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
    return Buffer.from(padded, "base64");
  } catch {
    return null;
  }
}

/**
 * إنشاء توكن موقّع بـ HMAC-SHA256 لرقم جوال العميل الموحّد (Fail-Closed)
 */
export function createVipCookieToken(normalizedPhone: string): string | null {
  const secret = getVipCookieSecret();
  if (!secret) return null;

  const cleanPhone = normalizeSaPhone(normalizedPhone);
  if (!cleanPhone || cleanPhone.length < 9) return null;

  const now = Math.floor(Date.now() / 1000);
  const payload: VipCookiePayload = {
    phone: cleanPhone,
    iat: now,
    exp: now + VIP_COOKIE_MAX_AGE,
  };

  const payloadB64 = toBase64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sigB64 = toBase64Url(signPayload(payloadB64, secret));

  return `${payloadB64}.${sigB64}`;
}

/**
 * التحقق من توقيع وصلاحية كوكي العميل الموقّع باستخدام crypto.timingSafeEqual (Fail-Closed)
 */
export function verifyVipCookieFromRequest(req: NextRequest): string | null {
  const secret = getVipCookieSecret();
  if (!secret) return null;

  const token = req.cookies.get(VIP_CUSTOMER_COOKIE)?.value;
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const providedSig = fromBase64Url(sigB64);
  if (!providedSig) return null;

  const expectedSig = signPayload(payloadB64, secret);
  if (providedSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(providedSig, expectedSig)) return null;

  const payloadBuf = fromBase64Url(payloadB64);
  if (!payloadBuf) return null;

  try {
    const parsed = JSON.parse(payloadBuf.toString("utf8")) as Partial<VipCookiePayload>;
    const now = Math.floor(Date.now() / 1000);

    if (
      typeof parsed.phone !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }

    const cleanPhone = normalizeSaPhone(parsed.phone);
    if (!cleanPhone || cleanPhone.length < 9) return null;

    return cleanPhone;
  } catch {
    return null;
  }
}
