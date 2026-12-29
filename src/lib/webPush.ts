import * as webpush from "web-push";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { normalizeSaPhone, getSaPhoneVariants } from "@/lib/phoneUtils";

interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
  badgeCount?: number;
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:support@bademsa.com";

  if (!publicKey || !privateKey) {
    return false;
  }

  if (!vapidConfigured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }
  return true;
}

async function dispatchToSubscriptions(
  subscriptions: PushSubscriptionRow[],
  payload: PushPayload
): Promise<void> {
  if (subscriptions.length === 0) return;
  if (!ensureVapidConfigured()) return;

  const supabase = getSupabaseAdmin();
  const serialized = JSON.stringify(payload);
  const expiredEndpoints: string[] = [];

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serialized,
          { TTL: 60 * 60 }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        } else {
          console.warn("Web Push delivery failed:", statusCode || err);
        }
      }
    })
  );

  if (expiredEndpoints.length > 0) {
    try {
      await supabase
        .from("push_subscriptions")
        .delete()
        .in("endpoint", expiredEndpoints);
    } catch (cleanupErr) {
      console.warn("Failed to cleanup expired push subscriptions:", cleanupErr);
    }
  }
}

/**
 * 1. إشعار فوري للأدمن عند وصول طلب جديد + تحديث عدّاد الأيقونة الرقمي
 */
export async function sendAdminNewOrderPush(params: {
  orderNumber: string;
  customerName: string;
  totalAmount: number;
  pendingCount: number;
}): Promise<void> {
  try {
    if (!ensureVapidConfigured()) return;
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("role", "admin");

    if (error || !data || data.length === 0) return;

    const totalFormatted = Number.isFinite(params.totalAmount)
      ? `${params.totalAmount.toFixed(2)} ر.س`
      : "";

    await dispatchToSubscriptions(data as PushSubscriptionRow[], {
      title: "🔔 طلب جديد في متجر بادم!",
      body: `طلب #${params.orderNumber} من ${params.customerName || "عميل جديد"}${
        totalFormatted ? ` — ${totalFormatted}` : ""
      }`,
      url: "/admin",
      tag: "badem-new-order",
      badgeCount: Math.max(1, Number(params.pendingCount) || 1),
    });
  } catch (err) {
    console.warn("sendAdminNewOrderPush error:", err);
  }
}

/**
 * 2. إشعار فوري للعميل عند تحديث حالة طلبه (محصور فقط في delivering و completed — ممنوع لـ baking)
 */
export async function sendCustomerOrderStatusPush(params: {
  phone: string;
  orderNumber: string;
  status: string;
}): Promise<void> {
  try {
    const cleanStatus = String(params.status || "").trim().toLowerCase();
    // قيد أمني وتشغيلي صارم: يُمنع منعاً باتاً إرسال إشعار لحالة baking
    if (cleanStatus !== "delivering" && cleanStatus !== "completed") {
      return;
    }

    if (!ensureVapidConfigured()) return;

    const variants = getSaPhoneVariants(params.phone);
    if (variants.length === 0) return;

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("role", "customer")
      .in("phone", variants);

    if (error || !data || data.length === 0) return;

    const isDelivering = cleanStatus === "delivering";
    await dispatchToSubscriptions(data as PushSubscriptionRow[], {
      title: isDelivering
        ? "🚚 طلبك خرج مع المندوب"
        : "✅ تم تسليم طلبك وإضافة النقاط!",
      body: isDelivering
        ? `طلبك الفاخر #${params.orderNumber} من متجر بادم في طريقه لعنوانك الآن.`
        : `بالعافية! تم تسليم طلبك #${params.orderNumber} من متجر بادم وإضافة نقاط الولاء لحسابك.`,
      url: "/",
      tag: `badem-order-${params.orderNumber}-${cleanStatus}`,
    });
  } catch (err) {
    console.warn("sendCustomerOrderStatusPush error:", err);
  }
}

/**
 * 3. إشعار فوري لعروض VIP الحصرية للعملاء المسجلين قبل إطلاق الكوبون فقط
 */
export async function sendVipBroadcastCouponPush(params: {
  code: string;
  discountPercentage: number;
  title?: string | null;
  couponCreatedAt: string;
}): Promise<void> {
  try {
    if (!ensureVapidConfigured()) return;
    if (!params.couponCreatedAt) return;

    const supabase = getSupabaseAdmin();

    // جلب جميع مشتركي العملاء أولاً لتقليص الاستعلام
    const { data: customerSubs, error: subsError } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth, phone")
      .eq("role", "customer")
      .not("phone", "is", null);

    if (subsError || !customerSubs || customerSubs.length === 0) return;

    // التحقق من العملاء الذين لديهم طلب غير ملغى قبل تاريخ إنشاء الكوبون
    const { data: priorOrders, error: ordersError } = await supabase
      .from("orders")
      .select("customer_phone")
      .lt("created_at", params.couponCreatedAt)
      .or("status.is.null,status.neq.cancelled");

    if (ordersError || !priorOrders || priorOrders.length === 0) return;

    const eligiblePhones = new Set<string>();
    for (const ord of priorOrders) {
      const norm = normalizeSaPhone(String(ord.customer_phone || ""));
      if (norm) eligiblePhones.add(norm);
    }

    if (eligiblePhones.size === 0) return;

    const eligibleSubs = customerSubs.filter((sub) => {
      const norm = normalizeSaPhone(String(sub.phone || ""));
      return Boolean(norm && eligiblePhones.has(norm));
    });

    if (eligibleSubs.length === 0) return;

    const cleanTitle =
      params.title?.replace(/\u2728/g, "").trim() || "👑 عرض VIP حصري من متجر بادم";

    await dispatchToSubscriptions(
      eligibleSubs.map((s) => ({
        endpoint: s.endpoint,
        p256dh: s.p256dh,
        auth: s.auth,
      })),
      {
        title: cleanTitle,
        body: `خصم ${params.discountPercentage}% باستخدام الكود ${params.code} — قسيمة حصرية لعملاء بادم المميزين.`,
        url: "/",
        tag: `badem-vip-${params.code}`,
      }
    );
  } catch (err) {
    console.warn("sendVipBroadcastCouponPush error:", err);
  }
}
