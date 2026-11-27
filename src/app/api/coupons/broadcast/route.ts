import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("coupons")
      .select("id, code, discount_percent, broadcast_title, badge_text, min_order_amount, expires_at, one_per_customer")
      .eq("is_active", true)
      .eq("is_broadcast", true)
      .order("created_at", { ascending: false });

    if (error) throw error;

    const now = new Date();
    const valid = (data || []).filter((c) => !c.expires_at || new Date(c.expires_at) >= now);

    return NextResponse.json({ coupons: valid });
  } catch (err) {
    console.error("Broadcast coupons GET error:", err);
    return NextResponse.json({ coupons: [] });
  }
}
