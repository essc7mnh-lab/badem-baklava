import crypto from "crypto";

/**
 * تشفير كلمة مرور الإدارة باستخدام scrypt وملح عشوائي 16 بايت.
 * الصيغة الناتجة: "<saltHex>:<derivedKeyHex>"
 */
export function hashScryptPassword(plainPassword: string): string {
  const saltHex = crypto.randomBytes(16).toString("hex");
  const derivedKeyHex = crypto.scryptSync(plainPassword, saltHex, 64).toString("hex");
  return `${saltHex}:${derivedKeyHex}`;
}

/**
 * التحقق الآمن من كلمة مرور الإدارة باستخدام scrypt + timingSafeEqual.
 * الصيغة المتوقعة لـ password_hash / ADMIN_PASSWORD_HASH هي: "<saltHex>:<derivedKeyHex>"
 */
export function verifyScryptPassword(plainPassword: string, storedHash: string | undefined | null): boolean {
  if (!plainPassword || !storedHash) return false;

  const trimmedHash = storedHash.trim();
  const parts = trimmedHash.split(":");
  if (parts.length !== 2) return false;

  const [saltHex, keyHex] = parts;
  if (!saltHex || !keyHex || keyHex.length % 2 !== 0) return false;

  try {
    const storedKeyBuf = Buffer.from(keyHex, "hex");
    if (storedKeyBuf.length < 32) return false;

    const derivedKeyBuf = crypto.scryptSync(plainPassword, saltHex, storedKeyBuf.length);
    if (derivedKeyBuf.length !== storedKeyBuf.length) return false;

    return crypto.timingSafeEqual(derivedKeyBuf, storedKeyBuf);
  } catch {
    return false;
  }
}
