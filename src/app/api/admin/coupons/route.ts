import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendVipBroadcastCouponPush } from "@/lib/webPush";

const COUPON_CODE_REGEX = /^[A-Z0-9_-]{2,40}$/;

interface SanitizedCouponPayload {
  code?: string;
  discount_percent?: number;
  one_per_customer?: boolean;
  max_uses?: number | null;
  min_order_amount?: number | null;
  expires_at?: string | null;
  is_active?: boolean;
  is_broadcast?: boolean;
  broadcast_title?: string | null;
  badge_text?: string | null;
}

function sanitizeCouponPayload(
  raw: Record<string, unknown>,
  mode: "create" | "update"
): { data?: SanitizedCouponPayload; error?: string } {
  const sanitized: SanitizedCouponPayload = {};

  if (mode === "create" || raw.code !== undefined) {
    const cleanCode = typeof raw.code === "string" ? raw.code.trim().toUpperCase() : "";
    if (!cleanCode || !COUPON_CODE_REGEX.test(cleanCode)) {
      return {
        error: "رمز الكوبون غير صالح (يجب أن يتكون من 2 إلى 40 حرفاً إنجليزياً أو رقماً أو - أو _).",
      };
    }
    sanitized.code = cleanCode;
  }

  if (mode === "create" || raw.discount_percent !== undefined) {
    const discount = Number(raw.discount_percent);
    if (!Number.isInteger(discount) || discount < 1 || discount > 100) {
      return { error: "نسبة الخصم يجب أن تكون رقماً صحيحاً بين 1 و 100." };
    }
    sanitized.discount_percent = discount;
  }

  if (raw.one_per_customer !== undefined) {
    sanitized.one_per_customer = Boolean(raw.one_per_customer);
  } else if (mode === "create") {
    sanitized.one_per_customer = false;
  }

  if (raw.max_uses !== undefined) {
    if (raw.max_uses === null || raw.max_uses === "") {
      sanitized.max_uses = null;
    } else {
      const maxUses = Number(raw.max_uses);
      if (!Number.isInteger(maxUses) || maxUses < 1) {
        return { error: "الحد الأقصى للاستخدام يجب أن يكون رقماً صحيحاً أكبر من أو يساوي 1." };
      }
      sanitized.max_uses = maxUses;
    }
  } else if (mode === "create") {
    sanitized.max_uses = null;
  }

  if (raw.min_order_amount !== undefined) {
    if (raw.min_order_amount === null || raw.min_order_amount === "") {
      sanitized.min_order_amount = null;
    } else {
      const minOrder = Number(raw.min_order_amount);
      if (!Number.isFinite(minOrder) || minOrder < 0) {
        return { error: "الحد الأدنى للطلب يجب أن يكون رقماً صالحاً أكبر من أو يساوي 0." };
      }
      sanitized.min_order_amount = Number(minOrder.toFixed(2));
    }
  } else if (mode === "create") {
    sanitized.min_order_amount = null;
  }

  if (raw.expires_at !== undefined) {
    if (raw.expires_at === null || raw.expires_at === "") {
      sanitized.expires_at = null;
    } else {
      const parsedDate = new Date(String(raw.expires_at));
      if (Number.isNaN(parsedDate.getTime())) {
        return { error: "تاريخ انتهاء الكوبون غير صالح." };
      }
      sanitized.expires_at = parsedDate.toISOString();
    }
  } else if (mode === "create") {
    sanitized.expires_at = null;
  }

  if (raw.is_active !== undefined) {
    sanitized.is_active = Boolean(raw.is_active);
  } else if (mode === "create") {
    sanitized.is_active = true;
  }

  if (raw.is_broadcast !== undefined) {
    sanitized.is_broadcast = Boolean(raw.is_broadcast);
  } else if (mode === "create") {
    sanitized.is_broadcast = false;
  }

  if (raw.broadcast_title !== undefined || mode === "create") {
    const broadcastEnabled = sanitized.is_broadcast ?? Boolean(raw.is_broadcast);
    if (!broadcastEnabled || raw.broadcast_title === null || raw.broadcast_title === "") {
      sanitized.broadcast_title = null;
    } else if (typeof raw.broadcast_title === "string") {
      sanitized.broadcast_title = raw.broadcast_title.trim().slice(0, 200) || null;
    } else {
      sanitized.broadcast_title = null;
    }
  }

  if (raw.badge_text !== undefined || mode === "create") {
    const broadcastEnabled = sanitized.is_broadcast ?? Boolean(raw.is_broadcast);
    if (!broadcastEnabled || raw.badge_text === null || raw.badge_text === "") {
      sanitized.badge_text = null;
    } else if (typeof raw.badge_text === "string") {
      sanitized.badge_text = raw.badge_text.trim().slice(0, 80) || null;
    } else {
      sanitized.badge_text = null;
    }
  }

  if (Object.keys(sanitized).length === 0) {
    return { error: "لا توجد حقول صالحة للتحديث." };
  }

  return { data: sanitized };
}

export async function POST(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const rawPayload = (await req.json()) as Record<string, unknown>;
    if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) {
      return NextResponse.json({ error: "بيانات الكوبون غير صالحة." }, { status: 400 });
    }

    const { data: cleanPayload, error: validationError } = sanitizeCouponPayload(rawPayload, "create");
    if (validationError || !cleanPayload) {
      return NextResponse.json({ error: validationError || "بيانات الكوبون غير صالحة." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: inserted, error } = await supabase
      .from("coupons")
      .insert([cleanPayload])
      .select("code, discount_percent, is_broadcast, is_active, broadcast_title, created_at")
      .single();
    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "رمز الكوبون مستخدم مسبقاً." }, { status: 409 });
      }
      throw error;
    }

    // 🔔 إرسال إشعار Web Push لعروض VIP للعملاء المسجلين قبل إطلاق الكوبون (بشكل آمن غير معطّل)
    if (inserted && inserted.is_broadcast === true && inserted.is_active !== false) {
      try {
        await sendVipBroadcastCouponPush({
          code: inserted.code,
          discountPercentage: Number(inserted.discount_percent) || 0,
          title: inserted.broadcast_title,
          couponCreatedAt: inserted.created_at || new Date().toISOString(),
        });
      } catch (pushErr) {
        console.warn("VIP broadcast coupon push failed:", pushErr);
      }
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin coupons POST error:", err);
    return NextResponse.json({ error: "تعذر إنشاء الكوبون." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { id?: string; payload?: Record<string, unknown> };
    if (
      !body?.id?.trim() ||
      !body.payload ||
      typeof body.payload !== "object" ||
      Array.isArray(body.payload)
    ) {
      return NextResponse.json({ error: "بيانات التحديث غير مكتملة." }, { status: 400 });
    }

    const { data: cleanPayload, error: validationError } = sanitizeCouponPayload(body.payload, "update");
    if (validationError || !cleanPayload) {
      return NextResponse.json({ error: validationError || "بيانات التحديث غير صالحة." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("coupons")
      .update(cleanPayload)
      .eq("id", body.id.trim());

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "رمز الكوبون مستخدم مسبقاً." }, { status: 409 });
      }
      throw error;
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin coupons PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث الكوبون." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const id = req.nextUrl.searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json({ error: "معرّف الكوبون مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("coupons").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin coupons DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف الكوبون." }, { status: 500 });
  }
}
