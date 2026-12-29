import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { verifyVipCookieFromRequest } from "@/lib/vipCookie";
import { normalizeSaPhone } from "@/lib/phoneUtils";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rateLimit";

const PUSH_SUBSCRIBE_RATE_LIMIT = {
  keyPrefix: "push_subscribe",
  limit: 20,
  windowSeconds: 5 * 60,
} as const;

function isValidHttpsEndpoint(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed.length < 10 || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return trimmed.length >= 8 && trimmed.length <= 512;
}

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, PUSH_SUBSCRIBE_RATE_LIMIT);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json().catch(() => null)) as {
      role?: string;
      subscription?: {
        endpoint?: string;
        keys?: {
          p256dh?: string;
          auth?: string;
        };
      };
    } | null;

    if (!body || (body.role !== "admin" && body.role !== "customer")) {
      return NextResponse.json({ error: "نوع الاشتراك غير صالح." }, { status: 400 });
    }

    let verifiedPhone: string | null = null;

    if (body.role === "admin") {
      const session = await verifyAdminSession(req);
      if (!session) {
        return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
      }
    } else {
      // الاعتماد الحصري على الكوكي الموقّع HttpOnly وتجاهل أي رقم في الـ body
      const cookiePhone = verifyVipCookieFromRequest(req);
      if (!cookiePhone) {
        return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
      }
      verifiedPhone = normalizeSaPhone(cookiePhone);
      if (!verifiedPhone || verifiedPhone.length < 9) {
        return NextResponse.json({ error: "رقم الجوال الموثّق غير صالح." }, { status: 401 });
      }
    }

    const endpoint = body.subscription?.endpoint;
    const p256dh = body.subscription?.keys?.p256dh;
    const auth = body.subscription?.keys?.auth;

    if (!isValidHttpsEndpoint(endpoint) || !isValidKey(p256dh) || !isValidKey(auth)) {
      return NextResponse.json({ error: "بيانات اشتراك الإشعارات غير صالحة." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("push_subscriptions").upsert(
      {
        role: body.role,
        phone: verifiedPhone,
        endpoint: endpoint.trim(),
        p256dh: p256dh.trim(),
        auth: auth.trim(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );

    if (error) {
      console.error("Push subscribe upsert error:", error);
      return NextResponse.json({ error: "تعذر حفظ اشتراك الإشعارات." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Push subscribe POST error:", err);
    return NextResponse.json({ error: "حدث خطأ غير متوقع." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, PUSH_SUBSCRIBE_RATE_LIMIT);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json().catch(() => null)) as {
      role?: string;
      endpoint?: string;
    } | null;

    if (!body || (body.role !== "admin" && body.role !== "customer")) {
      return NextResponse.json({ error: "بيانات إلغاء الاشتراك غير صالحة." }, { status: 400 });
    }

    if (!isValidHttpsEndpoint(body.endpoint)) {
      return NextResponse.json({ error: "رابط الاشتراك غير صالح." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    let deleteQuery = supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", body.endpoint.trim())
      .eq("role", body.role);

    if (body.role === "admin") {
      const session = await verifyAdminSession(req);
      if (!session) {
        return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
      }
    } else {
      const cookiePhone = verifyVipCookieFromRequest(req);
      if (!cookiePhone) {
        return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
      }
      const verifiedPhone = normalizeSaPhone(cookiePhone);
      if (!verifiedPhone || verifiedPhone.length < 9) {
        return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
      }
      deleteQuery = deleteQuery.eq("phone", verifiedPhone);
    }

    const { error } = await deleteQuery;
    if (error) {
      console.error("Push unsubscribe delete error:", error);
      return NextResponse.json({ error: "تعذر إلغاء اشتراك الإشعارات." }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Push subscribe DELETE error:", err);
    return NextResponse.json({ error: "حدث خطأ غير متوقع." }, { status: 500 });
  }
}
