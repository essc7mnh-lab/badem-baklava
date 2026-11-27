import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function PUT(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { points_per_sar?: number };
    const rate = Number(body.points_per_sar);
    if (!Number.isFinite(rate) || rate < 1) {
      return NextResponse.json({ error: "معدل النقاط غير صالح." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("store_settings").upsert({
      id: "loyalty",
      points_per_sar: rate,
      updated_at: new Date().toISOString(),
    });

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin loyalty PUT error:", err);
    return NextResponse.json({ error: "تعذر حفظ معدل النقاط." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const payload = (await req.json()) as Record<string, unknown>;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("loyalty_rewards").insert([payload]);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin loyalty POST error:", err);
    return NextResponse.json({ error: "تعذر إضافة المكافأة." }, { status: 500 });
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
      .from("loyalty_rewards")
      .update(body.payload)
      .eq("id", body.id.trim());

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin loyalty PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث المكافأة." }, { status: 500 });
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
      return NextResponse.json({ error: "معرّف المكافأة مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("loyalty_rewards").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin loyalty DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف المكافأة." }, { status: 500 });
  }
}
