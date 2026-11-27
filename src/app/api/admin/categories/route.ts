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
    const { error } = await supabase.from("categories").insert([payload]);
    if (error) throw error;

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin categories POST error:", err);
    return NextResponse.json({ error: "تعذر إضافة القسم." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      id?: string;
      payload?: Record<string, unknown>;
      swap?: Array<{ id: string; sort_order: number }>;
    };

    const supabase = getSupabaseAdmin();

    if (Array.isArray(body.swap) && body.swap.length > 0) {
      const results = await Promise.all(
        body.swap.map((item) =>
          supabase.from("categories").update({ sort_order: item.sort_order }).eq("id", item.id)
        )
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) throw firstErr;
      revalidatePath("/");
      return NextResponse.json({ success: true });
    }

    if (!body.id?.trim() || !body.payload) {
      return NextResponse.json({ error: "بيانات التحديث غير مكتملة." }, { status: 400 });
    }

    const { error } = await supabase
      .from("categories")
      .update(body.payload)
      .eq("id", body.id.trim());

    if (error) throw error;
    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin categories PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث القسم." }, { status: 500 });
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
      return NextResponse.json({ error: "معرّف القسم مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw error;

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin categories DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف القسم." }, { status: 500 });
  }
}
