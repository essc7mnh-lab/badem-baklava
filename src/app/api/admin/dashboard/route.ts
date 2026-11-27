import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const [catRes, prodRes, banRes, coupRes, ordCountRes, loyRes, setRes] = await Promise.all([
      supabase.from("categories").select("*").order("sort_order", { ascending: true }),
      supabase.from("products").select("*").order("created_at", { ascending: false }),
      supabase.from("banners").select("*").order("created_at", { ascending: false }),
      supabase.from("coupons").select("*").order("created_at", { ascending: false }),
      supabase.from("orders").select("id", { count: "exact", head: true }),
      supabase.from("loyalty_rewards").select("*").order("points_required", { ascending: true }),
      supabase.from("store_settings").select("*").eq("id", "loyalty").maybeSingle(),
    ]);

    return NextResponse.json({
      categories: catRes.data || [],
      products: prodRes.data || [],
      banners: banRes.data || [],
      coupons: coupRes.data || [],
      ordersTotalCount: ordCountRes.count ?? 0,
      loyaltyRewards: loyRes.data || [],
      pointsPerSar: setRes.data?.points_per_sar ? Number(setRes.data.points_per_sar) : 10,
    });
  } catch (err) {
    console.error("Admin dashboard fetch error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات لوحة التحكم." }, { status: 500 });
  }
}
