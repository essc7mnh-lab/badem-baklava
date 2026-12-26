import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";
import { getSaPhoneVariants } from "@/lib/phoneUtils";
import { verifyVipCookieFromRequest } from "@/lib/vipCookie";

const BROADCAST_RATE_LIMIT = {
  keyPrefix: "coupons_broadcast",
  limit: 20,
  windowSeconds: 5 * 60,
} as const;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store",
};

function extractCouponCodesFromNotes(notes?: string | null): string[] {
  if (!notes) return [];
  const found: string[] = [];
  const regex = /\[Coupon:\s*([^\]]+)\]/gi;
  let match: RegExpExecArray | null = null;
  while ((match = regex.exec(notes)) !== null) {
    const code = match[1]?.trim().toUpperCase();
    if (code) found.push(code);
  }
  return found;
}

function extractFirstName(fullName?: string | null): string | null {
  if (!fullName) return null;
  const trimmed = fullName.trim();
  if (!trimmed) return null;
  return trimmed.split(/\s+/)[0] || null;
}

export async function GET() {
  return NextResponse.json(
    { eligible: false, customerName: null, coupons: [] },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, BROADCAST_RATE_LIMIT);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    // الاعتماد الحصري على الكوكي الموقّع HttpOnly وتجاهل أي رقم قادم من الـ body أو الـ query
    const verifiedPhone = verifyVipCookieFromRequest(req);
    if (!verifiedPhone) {
      return NextResponse.json(
        { eligible: false, customerName: null, coupons: [] },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const variants = getSaPhoneVariants(verifiedPhone);
    if (variants.length === 0) {
      return NextResponse.json(
        { eligible: false, customerName: null, coupons: [] },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: customerOrders, error: ordersError } = await supabase
      .from("orders")
      .select("customer_name, coupon_code, notes, created_at, status")
      .in("customer_phone", variants)
      .or("status.is.null,status.neq.cancelled")
      .order("created_at", { ascending: false });

    if (ordersError) throw ordersError;

    if (!customerOrders || customerOrders.length === 0) {
      return NextResponse.json(
        { eligible: false, customerName: null, coupons: [] },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    let firstName: string | null = null;
    let firstOrderTimeMs: number | null = null;
    const usedCodes = new Set<string>();

    for (const ord of customerOrders) {
      if (!firstName && typeof ord.customer_name === "string" && ord.customer_name.trim()) {
        firstName = extractFirstName(ord.customer_name);
      }

      if (ord.created_at) {
        const ts = new Date(ord.created_at).getTime();
        if (!Number.isNaN(ts) && (firstOrderTimeMs === null || ts < firstOrderTimeMs)) {
          firstOrderTimeMs = ts;
        }
      }

      if (typeof ord.coupon_code === "string" && ord.coupon_code.trim()) {
        usedCodes.add(ord.coupon_code.trim().toUpperCase());
      }
      for (const noteCode of extractCouponCodesFromNotes(ord.notes)) {
        usedCodes.add(noteCode);
      }
    }

    if (firstOrderTimeMs === null) {
      return NextResponse.json(
        { eligible: false, customerName: null, coupons: [] },
        { status: 200, headers: NO_STORE_HEADERS }
      );
    }

    const { data: broadcastData, error: couponsError } = await supabase
      .from("coupons")
      .select(
        "id, code, discount_percent, broadcast_title, badge_text, min_order_amount, expires_at, one_per_customer, is_used, used_count, max_uses, created_at"
      )
      .eq("is_active", true)
      .eq("is_broadcast", true)
      .order("created_at", { ascending: false });

    if (couponsError) throw couponsError;

    const now = new Date();
    const valid = (broadcastData || [])
      .filter((c) => {
        if (c.is_used === true) return false;
        if (c.max_uses != null && (Number(c.used_count) || 0) >= Number(c.max_uses)) return false;
        if (c.expires_at && new Date(c.expires_at) < now) return false;

        const cleanCode = String(c.code || "").trim().toUpperCase();
        if (!cleanCode || usedCodes.has(cleanCode)) return false;

        // عرض الكوبونات التي أُنشئت بعد أول طلب للعميل فقط
        if (!c.created_at) return false;
        const couponCreatedMs = new Date(c.created_at).getTime();
        if (Number.isNaN(couponCreatedMs) || couponCreatedMs <= firstOrderTimeMs) return false;

        return true;
      })
      .map((c) => ({
        id: c.id,
        code: c.code,
        discount_percent: c.discount_percent,
        broadcast_title: c.broadcast_title,
        badge_text: c.badge_text,
        min_order_amount: c.min_order_amount,
        expires_at: c.expires_at,
        one_per_customer: c.one_per_customer,
      }));

    return NextResponse.json(
      { eligible: true, customerName: firstName, coupons: valid },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Broadcast coupons POST error:", err);
    return NextResponse.json(
      { eligible: false, customerName: null, coupons: [] },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  }
}
