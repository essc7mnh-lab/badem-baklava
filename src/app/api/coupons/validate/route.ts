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

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.couponsValidate);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json()) as {
      code?: string;
      subtotal?: number;
      phone?: string;
    };

    const cleanCode = body.code?.trim().toUpperCase() || "";
    const subtotal = Number(body.subtotal) || 0;
    const rawPhone = body.phone?.trim() || "";

    if (!cleanCode) {
      return NextResponse.json(
        { valid: false, message: "يرجى إدخال كود الخصم." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select("code, discount_percent, is_active, is_used, expires_at, max_uses, used_count, min_order_amount, one_per_customer")
      .ilike("code", cleanCode)
      .maybeSingle();

    if (error || !coupon || coupon.is_active === false || coupon.is_used === true) {
      return NextResponse.json({
        valid: false,
        message: "كود الخصم غير صالح أو تم إيقافه ❌",
      });
    }

    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return NextResponse.json({
        valid: false,
        message: "عذراً، انتهت صلاحية هذا الكود الترويجي ⏳",
      });
    }

    if (coupon.max_uses && (coupon.used_count || 0) >= coupon.max_uses) {
      return NextResponse.json({
        valid: false,
        message: "عذراً، وصل هذا الكوبون للحد الأقصى من الاستخدام 🚫",
      });
    }

    const minOrder = Number(coupon.min_order_amount) || 0;
    if (minOrder > 0 && subtotal < minOrder) {
      return NextResponse.json({
        valid: false,
        min_order_amount: minOrder,
        message: `الحد الأدنى لتفعيل هذا الكود هو ${minOrder} ر.س (سلتك الحالية: ${subtotal.toFixed(2)} ر.س)`,
      });
    }

    if (coupon.one_per_customer && rawPhone) {
      const normPhone = normalizeSaPhone(rawPhone);
      const { data: pastOrders } = await supabase
        .from("orders")
        .select("customer_phone, coupon_code, notes");

      const hasUsedBefore = (pastOrders || []).some((ord) => {
        if (normalizeSaPhone(String(ord.customer_phone || "")) !== normPhone) return false;
        const usedCode = String(ord.coupon_code || "").trim().toUpperCase();
        const notesStr = String(ord.notes || "").toUpperCase();
        return usedCode === cleanCode || notesStr.includes(`[COUPON: ${cleanCode}]`);
      });

      if (hasUsedBefore) {
        return NextResponse.json({
          valid: false,
          message: "⚠️ تم استخدام هذا الكود الترويجي مسبقاً بهذا الرقم! الخصم مخصص لمرة واحدة فقط لكل عميل.",
        });
      }
    }

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discount_percent: Number(coupon.discount_percent) || 0,
      min_order_amount: minOrder > 0 ? minOrder : null,
      message: `✨ تم تطبيق خصم ${coupon.discount_percent}% بنجاح!`,
    });
  } catch (err) {
    console.error("Coupon validate error:", err);
    return NextResponse.json(
      { valid: false, message: "تعذر التحقق من كود الخصم حالياً" },
      { status: 500 }
    );
  }
}
