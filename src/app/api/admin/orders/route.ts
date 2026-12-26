import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

function sanitizeSearchFilter(raw: string): string {
  // إزالة الفواصل والأقواس التي قد تكسر تعبير PostgREST .or()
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
    const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") || "25", 10) || 25));
    const status = (sp.get("status") || "all").trim();
    const rawSearch = sp.get("search") || "";
    const search = sanitizeSearchFilter(rawSearch);

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("orders")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    if (status === "received") {
      query = query.in("status", ["pending", "baking"]);
    } else if (status && status !== "all") {
      query = query.eq("status", status);
    }

    if (search) {
      query = query.or(
        `id.ilike.%${search}%,customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%,city.ilike.%${search}%,district.ilike.%${search}%`
      );
    }

    const { data, count, error } = await query.range(from, to);
    if (error) throw error;

    // حساب إجمالي المبيعات الصافية المؤكدة فقط (استبعاد الطلبات المعلّقة pending والملغاة cancelled)
    let totalRevenue = 0;
    let totalAllOrders = 0;
    const chunkSize = 1000;
    let offset = 0;
    while (true) {
      const { data: revChunk, error: revErr } = await supabase
        .from("orders")
        .select("total_amount, status")
        .range(offset, offset + chunkSize - 1);

      if (revErr || !revChunk || revChunk.length === 0) break;
      for (const row of revChunk) {
        const st = String(row.status || "pending").toLowerCase().trim();
        if (st !== "pending" && st !== "cancelled") {
          totalRevenue += Number(row.total_amount) || 0;
        }
      }
      totalAllOrders += revChunk.length;
      if (revChunk.length < chunkSize) break;
      offset += chunkSize;
    }

    const total = count ?? 0;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    return NextResponse.json({
      orders: data || [],
      total,
      totalAllOrders,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      page,
      pageSize,
      totalPages,
    });
  } catch (err) {
    console.error("Admin orders GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل الطلبات." }, { status: 500 });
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
      status?: string;
      customer_name?: string;
      customer_phone?: string;
      city?: string;
      district?: string;
      street?: string;
      total_amount?: number;
      delivery_fee?: number;
      notes?: string;
    };

    if (!body.id?.trim()) {
      return NextResponse.json({ error: "معرّف الطلب مطلوب." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {};
    if (body.status !== undefined) updatePayload.status = body.status;
    if (body.customer_name !== undefined) updatePayload.customer_name = body.customer_name;
    if (body.customer_phone !== undefined) updatePayload.customer_phone = body.customer_phone;
    if (body.city !== undefined) updatePayload.city = body.city;
    if (body.district !== undefined) updatePayload.district = body.district;
    if (body.street !== undefined) updatePayload.street = body.street;
    if (body.total_amount !== undefined) updatePayload.total_amount = Number(body.total_amount);
    if (body.delivery_fee !== undefined) updatePayload.delivery_fee = Number(body.delivery_fee);
    if (body.notes !== undefined) updatePayload.notes = body.notes;

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("orders")
      .update(updatePayload)
      .eq("id", body.id.trim());

    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin orders PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث بيانات الطلب." }, { status: 500 });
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
      return NextResponse.json({ error: "معرّف الطلب مطلوب." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Admin orders DELETE error:", err);
    return NextResponse.json({ error: "تعذر حذف الطلب." }, { status: 500 });
  }
}
