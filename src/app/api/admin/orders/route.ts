import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendCustomerOrderStatusPush } from "@/lib/webPush";

const ALLOWED_ORDER_STATUSES = new Set([
  "pending",
  "baking",
  "delivering",
  "completed",
  "cancelled",
]);

interface RawOrderItemInput {
  id?: string | number;
  title?: unknown;
  price?: unknown;
  quantity?: unknown;
  portion?: unknown;
  portionNote?: unknown;
  image?: unknown;
  is_custom_box?: unknown;
}

function sanitizeOrderItems(rawItems: unknown): {
  items?: Array<Record<string, unknown>>;
  error?: string;
} {
  if (!Array.isArray(rawItems)) {
    return { error: "قائمة الأصناف يجب أن تكون مصفوفة صالحة." };
  }

  const sanitized: Array<Record<string, unknown>> = [];
  for (const raw of rawItems as RawOrderItemInput[]) {
    if (!raw || typeof raw !== "object") {
      return { error: "أحد عناصر الأصناف غير صالح." };
    }

    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    const price = Number(raw.price);
    const quantity = Number(raw.quantity);

    if (!title) {
      return { error: "اسم الصنف مطلوب لكل عنصر في الطلب." };
    }
    if (!Number.isFinite(price) || price < 0) {
      return { error: `سعر الصنف (${title}) يجب أن يكون رقماً صالحاً أكبر من أو يساوي 0.` };
    }
    if (!Number.isInteger(quantity) || quantity < 1) {
      return { error: `كمية الصنف (${title}) يجب أن تكون رقماً صحيحاً أكبر من أو يساوي 1.` };
    }

    const item: Record<string, unknown> = {
      title: title.slice(0, 200),
      price: Number(price.toFixed(2)),
      quantity,
    };

    if (raw.id !== undefined && raw.id !== null && String(raw.id).trim()) {
      item.id = String(raw.id).trim();
    }
    if (typeof raw.portion === "string" && raw.portion.trim()) {
      item.portion = raw.portion.trim().slice(0, 120);
    }
    if (typeof raw.portionNote === "string" && raw.portionNote.trim()) {
      item.portionNote = raw.portionNote.trim().slice(0, 200);
    }
    if (typeof raw.image === "string" && raw.image.trim()) {
      item.image = raw.image.trim().slice(0, 500);
    }
    if (typeof raw.is_custom_box === "boolean") {
      item.is_custom_box = raw.is_custom_box;
    }

    sanitized.push(item);
  }

  return { items: sanitized };
}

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
      items?: unknown;
      subtotal?: number;
      discount_amount?: number;
      delivery_fee?: number;
      total_amount?: number;
      notes?: string;
    };

    if (!body.id?.trim()) {
      return NextResponse.json({ error: "معرّف الطلب مطلوب." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = {};

    if (body.status !== undefined) {
      const cleanStatus = String(body.status).trim().toLowerCase();
      if (!ALLOWED_ORDER_STATUSES.has(cleanStatus)) {
        return NextResponse.json({ error: "حالة الطلب غير صالحة." }, { status: 400 });
      }
      updatePayload.status = cleanStatus;
    }

    if (body.items !== undefined) {
      const { items: sanitizedItems, error: itemsError } = sanitizeOrderItems(body.items);
      if (itemsError || !sanitizedItems) {
        return NextResponse.json({ error: itemsError || "أصناف الطلب غير صالحة." }, { status: 400 });
      }
      updatePayload.items = sanitizedItems;
    }

    if (body.customer_name !== undefined) updatePayload.customer_name = String(body.customer_name).trim();
    if (body.customer_phone !== undefined) updatePayload.customer_phone = String(body.customer_phone).trim();
    if (body.city !== undefined) updatePayload.city = String(body.city).trim();
    if (body.district !== undefined) updatePayload.district = String(body.district).trim();
    if (body.street !== undefined) updatePayload.street = String(body.street).trim();
    if (body.notes !== undefined) updatePayload.notes = String(body.notes);

    if (body.subtotal !== undefined) {
      const val = Number(body.subtotal);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json({ error: "قيمة مجموع الأصناف غير صالحة." }, { status: 400 });
      }
      updatePayload.subtotal = Number(val.toFixed(2));
    }

    if (body.discount_amount !== undefined) {
      const val = Number(body.discount_amount);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json({ error: "قيمة الخصم غير صالحة." }, { status: 400 });
      }
      updatePayload.discount_amount = Number(val.toFixed(2));
    }

    if (body.delivery_fee !== undefined) {
      const val = Number(body.delivery_fee);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json({ error: "قيمة رسوم التوصيل غير صالحة." }, { status: 400 });
      }
      updatePayload.delivery_fee = Number(val.toFixed(2));
    }

    if (body.total_amount !== undefined) {
      const val = Number(body.total_amount);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json({ error: "المبلغ الإجمالي يجب أن يكون أكبر من أو يساوي 0." }, { status: 400 });
      }
      updatePayload.total_amount = Number(val.toFixed(2));
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: "لا توجد بيانات صالحة للتحديث." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const orderId = body.id.trim();
    const nextStatus = typeof body.status === "string" ? body.status.trim().toLowerCase() : "";
    const shouldCheckStatusPush = nextStatus === "delivering" || nextStatus === "completed";

    let previousStatus = "";
    let existingPhone = "";
    if (shouldCheckStatusPush) {
      const { data: existingOrder } = await supabase
        .from("orders")
        .select("status, customer_phone")
        .eq("id", orderId)
        .maybeSingle();
      previousStatus = String(existingOrder?.status || "").trim().toLowerCase();
      existingPhone = String(existingOrder?.customer_phone || "").trim();
    }

    const { error } = await supabase
      .from("orders")
      .update(updatePayload)
      .eq("id", orderId);

    if (error) throw error;

    // 🔔 إرسال إشعار Web Push للعميل فقط عند الانتقال إلى delivering أو completed (ممنوع لـ baking)
    if (shouldCheckStatusPush && previousStatus !== nextStatus) {
      try {
        const targetPhone = (body.customer_phone?.trim() || existingPhone).trim();
        if (targetPhone) {
          await sendCustomerOrderStatusPush({
            phone: targetPhone,
            orderNumber: orderId,
            status: nextStatus,
          });
        }
      } catch (pushErr) {
        console.warn("Customer order-status push failed:", pushErr);
      }
    }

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
