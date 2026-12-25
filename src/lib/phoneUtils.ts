/**
 * توحيد أرقام الجوال السعودية إلى الصيغة القياسية (05XXXXXXXX)
 */
export function normalizeSaPhone(phone: string): string {
  const digits = String(phone || "").replace(/[^0-9]/g, "");
  if (digits.startsWith("00966")) return "0" + digits.slice(5);
  if (digits.startsWith("966")) return "0" + digits.slice(3);
  if (digits.startsWith("5") && digits.length === 9) return "0" + digits;
  return digits;
}

/**
 * توليد الصيغ المحتملة لرقم الجوال المخزّنة في جدول orders
 * لاستخدامها مباشرة مع .in("customer_phone", variants) دون جلب كامل الجدول
 */
export function getSaPhoneVariants(phone: string): string[] {
  const raw = String(phone || "").trim();
  const normalized = normalizeSaPhone(raw);
  if (!normalized || normalized.length < 9) return [];

  const variants = new Set<string>();
  variants.add(normalized);
  if (raw) variants.add(raw);

  if (normalized.startsWith("05") && normalized.length === 10) {
    const withoutZero = normalized.slice(1); // 5XXXXXXXX
    variants.add(withoutZero);
    variants.add(`966${withoutZero}`);
    variants.add(`+966${withoutZero}`);
    variants.add(`00966${withoutZero}`);
  }

  return Array.from(variants);
}
