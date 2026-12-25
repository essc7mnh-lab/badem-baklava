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

const REWARDS_GET_RATE_LIMIT = {
  keyPrefix: "rewards_get",
  limit: 20,
  windowSeconds: 5 * 60,
} as const;

export async function GET(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, REWARDS_GET_RATE_LIMIT);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const rawPhone = req.nextUrl.searchParams.get("phone")?.trim() || "";
    const normPhone = normalizeSaPhone(rawPhone);
    const supabase = getSupabaseAdmin();

    const [rewardsRes, settingsRes] = await Promise.all([
      supabase
        .from("loyalty_rewards")
        .select("id, title_ar, title_en, discount_percent, points_required")
        .order("points_required", { ascending: true }),
      supabase
        .from("store_settings")
        .select("points_per_sar")
        .eq("id", "loyalty")
        .maybeSingle(),
    ]);

    const pointsPerSar = Number(settingsRes.data?.points_per_sar) || 10;
    let availablePoints = 0;
    let activeCoupons: Array<{ code: string; discount_percent: number; created_at: string }> = [];

    if (normPhone && normPhone.length >= 9) {
      const [completedOrdersRes, redemptionsRes] = await Promise.all([
        supabase
          .from("orders")
          .select("subtotal, total_amount, customer_phone")
          .eq("status", "completed"),
        supabase
          .from("loyalty_redemptions")
          .select("points_spent, coupon_code, discount_percent, created_at")
          .eq("normalized_phone", normPhone)
          .order("created_at", { ascending: false }),
      ]);

      const totalEarned = (completedOrdersRes.data || [])
        .filter((o) => normalizeSaPhone(String(o.customer_phone || "")) === normPhone)
        .reduce((sum, ord) => {
          const productAmount = parseFloat(String(ord.subtotal || ord.total_amount || "0"));
          return sum + Math.floor(productAmount * pointsPerSar);
        }, 0);

      const redemptions = redemptionsRes.data || [];
      const totalSpent = redemptions.reduce((sum, r) => sum + (Number(r.points_spent) || 0), 0);
      availablePoints = Math.max(0, totalEarned - totalSpent);

      const redeemedCodes = redemptions.map((r) => r.coupon_code).filter(Boolean);
      if (redeemedCodes.length > 0) {
        const { data: validCoupons } = await supabase
          .from("coupons")
          .select("code, discount_percent, created_at")
          .in("code", redeemedCodes)
          .eq("is_used", false)
          .eq("is_active", true);

        if (validCoupons) {
          activeCoupons = validCoupons.map((c) => ({
            code: String(c.code),
            discount_percent: Number(c.discount_percent) || 0,
            created_at: String(c.created_at || new Date().toISOString()),
          }));
        }
      }
    }

    return NextResponse.json({
      rewards: rewardsRes.data || [],
      pointsPerSar,
      points: availablePoints,
      coupons: activeCoupons,
    });
  } catch (err) {
    console.error("Rewards GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات المكافآت." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.rewards);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json()) as { phone?: string; rewardId?: string };
    const cleanPhone = body.phone?.trim() || "";
    const rewardId = body.rewardId?.trim() || "";

    if (!cleanPhone || normalizeSaPhone(cleanPhone).length < 9) {
      return NextResponse.json(
        { error: "يرجى تسجيل رقم الجوال في ملفك الشخصي أولاً لاستبدال النقاط." },
        { status: 400 }
      );
    }

    if (!rewardId) {
      return NextResponse.json({ error: "معرّف المكافأة غير صالح." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.rpc("redeem_loyalty_reward_atomic", {
      p_phone: cleanPhone,
      p_reward_id: rewardId,
    });

    if (error) {
      console.error("redeem_loyalty_reward_atomic error:", error);
      return NextResponse.json(
        { error: "تعذر إتمام الاستبدال حالياً، يرجى المحاولة لاحقاً." },
        { status: 500 }
      );
    }

    const result = data as {
      success: boolean;
      error?: string;
      code?: string;
      discount_percent?: number;
      remaining_points?: number;
      created_at?: string;
    };

    if (!result?.success) {
      return NextResponse.json(
        { error: result?.error || "رصيد نقاطك غير كافٍ لهذا الخصم." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      coupon: {
        code: result.code,
        discount_percent: result.discount_percent,
        created_at: result.created_at || new Date().toISOString(),
      },
      remainingPoints: result.remaining_points ?? 0,
    });
  } catch (err) {
    console.error("Rewards POST error:", err);
    return NextResponse.json({ error: "تعذر الاستبدال حالياً." }, { status: 500 });
  }
}
