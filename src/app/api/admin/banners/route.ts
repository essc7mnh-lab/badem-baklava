import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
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
    const { error } = await supabase.from("banners").insert([payload]);
    if (error) throw error;

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin banners POST error:", err);
    return NextResponse.json({ error: "تعذر نشر البانر." }, { status: 500 });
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
      .from("banners")
      .update(body.payload)
      .eq("id", body.id.trim());

    if (error) throw error;
    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin banners PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث البانر." }, { status: 500 });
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
      return NextResponse.json({ error: "معرّف البانر مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("banners").delete().eq("id", id);
    if (error) throw error;

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin banners DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف البانر." }, { status: 500 });
  }
}
