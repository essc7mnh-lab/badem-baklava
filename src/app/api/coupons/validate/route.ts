import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";
import { normalizeSaPhone, getSaPhoneVariants } from "@/lib/phoneUtils";
import { verifyVipCookieFromRequest } from "@/lib/vipCookie";

const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,40}$/;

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

    if (!COUPON_CODE_REGEX.test(cleanCode)) {
      return NextResponse.json(
        { valid: false, message: "صيغة كود الخصم غير صالحة." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: coupon, error } = await supabase
      .from("coupons")
      .select(
        "code, discount_percent, is_active, is_used, is_broadcast, created_at, expires_at, max_uses, used_count, min_order_amount, one_per_customer"
      )
      .eq("code", cleanCode)
      .maybeSingle();

    if (error || !coupon || coupon.is_active === false || coupon.is_used === true) {
      return NextResponse.json({
        valid: false,
        message: "كود الخصم غير صالح أو تم إيقافه ❌",
      });
    }

    if (coupon.is_broadcast === true) {
      const effectivePhone = rawPhone || verifyVipCookieFromRequest(req) || "";
      const variants = getSaPhoneVariants(effectivePhone);
      if (variants.length === 0) {
        return NextResponse.json(
          {
            valid: false,
            message: "هذا الكوبون حصري لعملاء بادم المسجلين سابقاً — يرجى إدخال رقم جوالك المسجّل أولاً.",
          },
          { status: 400 }
        );
      }

      let priorQuery = supabase
        .from("orders")
        .select("id")
        .in("customer_phone", variants)
        .or("status.is.null,status.neq.cancelled");

      if (coupon.created_at) {
        priorQuery = priorQuery.lt("created_at", coupon.created_at);
      }

      const { data: priorOrders, error: priorOrdersError } = await priorQuery.limit(1);

      if (priorOrdersError) {
        console.error("Broadcast eligibility lookup error:", priorOrdersError);
        return NextResponse.json(
          { valid: false, message: "تعذر التحقق من أهلية الكوبون حالياً" },
          { status: 500 }
        );
      }

      if (!priorOrders || priorOrders.length === 0) {
        return NextResponse.json(
          {
            valid: false,
            message: "عذراً، هذا الكوبون مخصص للعملاء المسجلين قبل إطلاق هذا العرض فقط.",
          },
          { status: 400 }
        );
      }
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
      const exactCode = String(coupon.code || cleanCode).trim().toUpperCase();
      const { data: pastOrders, error: pastOrdersError } = await supabase
        .from("orders")
        .select("customer_phone, coupon_code, notes")
        .or(`coupon_code.eq.${exactCode},notes.ilike.%[Coupon: ${exactCode}]%`);

      if (pastOrdersError) {
        console.error("Coupon usage lookup error:", pastOrdersError);
        return NextResponse.json(
          { valid: false, message: "تعذر التحقق من سجل استخدام الكوبون حالياً" },
          { status: 500 }
        );
      }

      const hasUsedBefore = (pastOrders || []).some((ord) => {
        if (normalizeSaPhone(String(ord.customer_phone || "")) !== normPhone) return false;
        const usedCode = String(ord.coupon_code || "").trim().toUpperCase();
        const notesStr = String(ord.notes || "").toUpperCase();
        return usedCode === exactCode || notesStr.includes(`[COUPON: ${exactCode}]`);
      });

      if (hasUsedBefore) {
        return NextResponse.json({
          valid: false,
          message: "⚠️ تم استخدام هذا الكود الترويجي مسبقاً بهذا الرقم! الخصم مخصص لمرة واحدة فقط لكل عميل.",
        });
      }
    }

    const safeDiscountPercent = Math.min(100, Math.max(0, Number(coupon.discount_percent) || 0));

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discount_percent: safeDiscountPercent,
      min_order_amount: minOrder > 0 ? minOrder : null,
      message: `تم تطبيق خصم ${safeDiscountPercent}% بنجاح!`,
    });
  } catch (err) {
    console.error("Coupon validate error:", err);
    return NextResponse.json(
      { valid: false, message: "تعذر التحقق من كود الخصم حالياً" },
      { status: 500 }
    );
  }
}
