import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const [{ data: sData }, { data: tData }, { data: cData }] = await Promise.all([
      supabase.from("box_builder_settings").select("*").eq("id", "default").maybeSingle(),
      supabase.from("custom_box_tiers").select("*").order("capacity", { ascending: true }),
      supabase.from("categories").select("*"),
    ]);

    return NextResponse.json({
      settings: sData || null,
      tiers: tData || [],
      categories: cData || [],
    });
  } catch (err) {
    console.error("Admin box-settings GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل إعدادات البوكسات." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      settings?: {
        pricing_mode: "dynamic" | "fixed";
        packaging_fee: number;
        is_enabled: boolean;
        allowed_categories: string[];
      };
      tiers?: Array<{
        id: string;
        name_ar: string;
        name_en: string;
        subtitle_ar?: string;
        capacity: number;
        price: number;
        is_active?: boolean;
      }>;
    };

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();

    if (body.settings) {
      const { error: sErr } = await supabase.from("box_builder_settings").upsert({
        id: "default",
        pricing_mode: body.settings.pricing_mode,
        packaging_fee: Number(body.settings.packaging_fee) || 0,
        is_enabled: Boolean(body.settings.is_enabled),
        allowed_categories: Array.isArray(body.settings.allowed_categories)
          ? body.settings.allowed_categories
          : [],
        updated_at: now,
      });
      if (sErr) throw sErr;
    }

    if (Array.isArray(body.tiers) && body.tiers.length > 0) {
      const tiersPayload = body.tiers.map((t) => ({
        id: t.id,
        name_ar: t.name_ar,
        name_en: t.name_en,
        subtitle_ar: t.subtitle_ar || "",
        capacity: Number(t.capacity),
        price: Number(t.price),
        is_active: t.is_active ?? true,
        updated_at: now,
      }));

      const { error: tErr } = await supabase.from("custom_box_tiers").upsert(tiersPayload);
      if (tErr) throw tErr;
    }

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin box-settings PUT error:", err);
    return NextResponse.json({ error: "تعذر حفظ إعدادات البوكسات." }, { status: 500 });
  }
}
