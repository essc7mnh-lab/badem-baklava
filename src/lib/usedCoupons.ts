const USED_COUPONS_STORAGE_KEY = "badem_used_broadcast_coupons";
export const COUPONS_UPDATED_EVENT = "badem_coupons_updated";

export function getUsedCoupons(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(USED_COUPONS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((code) => code.trim().toUpperCase())
    );
  } catch {
    return new Set();
  }
}

export function markCouponAsUsed(code: string): void {
  if (typeof window === "undefined") return;
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return;

  try {
    const existing = getUsedCoupons();
    existing.add(cleanCode);
    window.localStorage.setItem(USED_COUPONS_STORAGE_KEY, JSON.stringify(Array.from(existing)));
    window.dispatchEvent(new Event(COUPONS_UPDATED_EVENT));
  } catch {
    // تجاوز صامت عند تعطيل التخزين المحلي
  }
}
