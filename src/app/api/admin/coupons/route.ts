import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const payload = (await req.json()) as Record<string, unknown>;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("coupons").insert([payload]);
    if (error) throw error;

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
    if (!body.id?.trim() || !body.payload) {
      return NextResponse.json({ error: "بيانات التحديث غير مكتملة." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("coupons")
      .update(body.payload)
      .eq("id", body.id.trim());

    if (error) throw error;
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
