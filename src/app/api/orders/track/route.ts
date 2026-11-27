import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";

function normalizeSaPhone(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("00966")) return "0" + digits.slice(5);
  if (digits.startsWith("966")) return "0" + digits.slice(3);
  if (digits.startsWith("5") && digits.length === 9) return "0" + digits;
  return digits;
}

/**
 * تتبع آمن لحالة طلبات العميل عبر السيرفر فقط:
 * يتطلب مطابقة (رقم الطلب + رقم الجوال الموحد) معاً لمنع IDOR ومنع تسريب طلبات العملاء الآخرين.
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.ordersTrack);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json()) as {
      phone?: string;
      orderIds?: string[];
    };

    const normPhone = normalizeSaPhone(body.phone?.trim() || "");
    const cleanIds = Array.isArray(body.orderIds)
      ? body.orderIds
          .map((id) => String(id || "").trim())
          .filter((id) => id.length > 0 && id.length <= 64)
          .slice(0, 30)
      : [];

    if (!normPhone || normPhone.length < 9 || cleanIds.length === 0) {
      return NextResponse.json({ orders: [] });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("orders")
      .select("id, status, subtotal, total_amount, customer_phone")
      .in("id", cleanIds);

    if (error) throw error;

    const matched = (data || [])
      .filter((row) => normalizeSaPhone(String(row.customer_phone || "")) === normPhone)
      .map((row) => ({
        id: row.id,
        status: row.status,
        subtotal: row.subtotal,
        total_amount: row.total_amount,
      }));

    return NextResponse.json({ orders: matched });
  } catch (err) {
    console.error("Order tracking error:", err);
    return NextResponse.json({ orders: [] }, { status: 500 });
  }
}
