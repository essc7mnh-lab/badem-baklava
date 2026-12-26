import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

function sanitizeSearchFilter(raw: string): string {
  return raw.replace(/[,()'"\\]/g, " ").trim().slice(0, 80);
}

export async function GET(req: NextRequest) {
  const session = await verifyAdminSession(req);
  if (!session) {
    return NextResponse.json({ error: "غير مصرح بالوصول." }, { status: 401 });
  }

  try {
    const supabase = getSupabaseAdmin();
    const sp = req.nextUrl.searchParams;
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") || "20", 10) || 20));
    const ratingParam = (sp.get("rating") || "all").trim();
    const approval = (sp.get("approval") || "all").trim();
    const search = sanitizeSearchFilter(sp.get("search") || "");

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("reviews")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    if (ratingParam !== "all") {
      const ratingNum = parseInt(ratingParam, 10);
      if (ratingNum >= 1 && ratingNum <= 5) {
        query = query.eq("rating", ratingNum);
      }
    }

    if (approval === "approved") {
      query = query.eq("is_approved", true);
    } else if (approval === "pending") {
      query = query.eq("is_approved", false);
    }

    if (search) {
      query = query.or(
        `customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%,comment.ilike.%${search}%`
      );
    }

    const [{ data, count, error }, { data: ratingRows }] = await Promise.all([
      query.range(from, to),
      supabase.from("reviews").select("rating").limit(5000),
    ]);

    if (error) throw error;

    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    let averageRating = "5.0";
    if (ratingRows && ratingRows.length > 0) {
      const sum = ratingRows.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
      averageRating = (sum / ratingRows.length).toFixed(1);
    }

    return NextResponse.json({
      reviews: data || [],
      total,
      totalAllReviews: ratingRows?.length ?? total,
      averageRating,
      page,
      pageSize,
      totalPages,
    });
  } catch (err) {
    console.error("Admin reviews GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل التعليقات." }, { status: 500 });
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
      is_approved?: boolean;
      comment?: string;
      rating?: number;
    };

    if (!body.id?.trim()) {
      return NextResponse.json({ error: "معرّف التقييم مطلوب." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {};
    if (body.is_approved !== undefined) updatePayload.is_approved = Boolean(body.is_approved);
    if (body.comment !== undefined) updatePayload.comment = body.comment.trim();
    if (body.rating !== undefined) updatePayload.rating = Number(body.rating);

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("reviews")
      .update(updatePayload)
      .eq("id", body.id.trim());

    if (error) throw error;
    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin reviews PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث التقييم." }, { status: 500 });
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
      return NextResponse.json({ error: "معرّف التقييم مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("reviews").delete().eq("id", id);
    if (error) throw error;

    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin reviews DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف التقييم." }, { status: 500 });
  }
}
