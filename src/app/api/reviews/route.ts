import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";

/**
 * جلب التقييمات المعتمدة فقط (بدون إرجاع customer_phone نهائياً)
 */
export async function GET(req: NextRequest) {
  try {
    const productId = req.nextUrl.searchParams.get("productId")?.trim();
    if (!productId) {
      return NextResponse.json({ reviews: [] });
    }

    const supabase = getSupabaseAdmin();
    let { data, error } = await supabase
      .from("reviews")
      .select("id, product_id, customer_name, rating, comment, created_at")
      .eq("product_id", productId)
      .eq("is_approved", true)
      .order("created_at", { ascending: false })
      .limit(50);

    // توافق مؤقت إذا لم يُشغَّل ملف الهجرة 02 لإضافة عمود is_approved بعد
    if (error && error.code === "42703") {
      const fallback = await supabase
        .from("reviews")
        .select("id, product_id, customer_name, rating, comment, created_at")
        .eq("product_id", productId)
        .order("created_at", { ascending: false })
        .limit(50);
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      if (error.code === "22P02") {
        return NextResponse.json({ reviews: [] });
      }
      throw error;
    }
    return NextResponse.json({ reviews: data || [] });
  } catch (err) {
    console.error("Public reviews GET error:", err);
    return NextResponse.json({ reviews: [] }, { status: 500 });
  }
}

/**
 * إضافة تقييم جديد عبر السيرفر مع التحقق من الحد الأقصى (تعليقين لكل رقم جوال لكل منتج)
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.reviews);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const body = (await req.json()) as {
      productId?: string | number;
      customerName?: string;
      customerPhone?: string;
      rating?: number;
      comment?: string;
    };

    const productId = String(body.productId ?? "").trim();
    const customerName = body.customerName?.trim().slice(0, 80) || "";
    const customerPhone = body.customerPhone?.trim().slice(0, 25) || "";
    const rating = Math.round(Number(body.rating));
    const comment = body.comment?.trim().slice(0, 1000) || "";

    if (!productId || !customerName || !customerPhone || !comment) {
      return NextResponse.json({ error: "يرجى إكمال كافة الحقول المطلوبة." }, { status: 400 });
    }

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json({ error: "التقييم يجب أن يكون بين 1 و 5 نجوم." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existingReviews, error: countError } = await supabase
      .from("reviews")
      .select("id")
      .eq("product_id", productId)
      .eq("customer_phone", customerPhone);

    if (countError) throw countError;

    if (existingReviews && existingReviews.length >= 2) {
      return NextResponse.json(
        { error: "عذراً، لقد وصلت الحد الأقصى المسموح (تعليقين اثنين) لهذا المنتج." },
        { status: 400 }
      );
    }

    let { data, error } = await supabase
      .from("reviews")
      .insert([
        {
          product_id: productId,
          customer_name: customerName,
          customer_phone: customerPhone,
          rating,
          comment,
          is_approved: true,
        },
      ])
      .select("id, product_id, customer_name, rating, comment, created_at")
      .single();

    if (error && error.code === "42703") {
      const fallback = await supabase
        .from("reviews")
        .insert([
          {
            product_id: productId,
            customer_name: customerName,
            customer_phone: customerPhone,
            rating,
            comment,
          },
        ])
        .select("id, product_id, customer_name, rating, comment, created_at")
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) throw error;

    return NextResponse.json({ success: true, review: data });
  } catch (err) {
    console.error("Public reviews POST error:", err);
    return NextResponse.json(
      { error: "تعذر إرسال التقييم، يرجى المحاولة لاحقاً." },
      { status: 500 }
    );
  }
}
