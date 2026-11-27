import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/adminAuth";
import { getSupabaseAdmin } from "@/lib/supabase/server";

interface CustomerAgg {
  phone: string;
  name: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderDate: string;
  cities: string[];
  tier: "vip" | "loyal" | "new";
}

function normalizePhone(rawPhone: string): string {
  const cleanPhone = rawPhone.replace(/[^0-9]/g, "");
  if (cleanPhone.startsWith("00966")) return "0" + cleanPhone.slice(5);
  if (cleanPhone.startsWith("966")) return "0" + cleanPhone.slice(3);
  if (cleanPhone.startsWith("5") && cleanPhone.length === 9) return "0" + cleanPhone;
  return cleanPhone;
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
    const tierFilter = (sp.get("tier") || "all").trim();
    const sortBy = (sp.get("sortBy") || "spent").trim();
    const search = (sp.get("search") || "").toLowerCase().trim();

    // جلب جميع الطلبات على دفعات (1000 صف لكل دفعة) لتجاوز حد PostgREST الصامت
    const customerMap = new Map<
      string,
      {
        name: string;
        phone: string;
        ordersCount: number;
        totalSpent: number;
        lastOrderDate: string;
        citiesSet: Set<string>;
      }
    >();

    const chunkSize = 1000;
    let offset = 0;
    while (true) {
      const { data: chunk, error } = await supabase
        .from("orders")
        .select("customer_name, customer_phone, total_amount, city, status, created_at")
        .range(offset, offset + chunkSize - 1);

      if (error) throw error;
      if (!chunk || chunk.length === 0) break;

      for (const ord of chunk) {
        const rawPhone = String(ord.customer_phone || "").trim();
        if (!rawPhone) continue;
        const finalPhone = normalizePhone(rawPhone);
        if (!finalPhone) continue;

        const st = String(ord.status || "pending").toLowerCase().trim();
        const isConfirmed = st !== "pending" && st !== "cancelled";
        const orderAmount = isConfirmed ? Number(ord.total_amount) || 0 : 0;
        const orderDate = ord.created_at || new Date().toISOString();
        const customerName = String(ord.customer_name || "").trim() || "عميل بادَم";
        const cityName = String(ord.city || "الرياض").trim();

        const existing = customerMap.get(finalPhone);
        if (!existing) {
          customerMap.set(finalPhone, {
            name: customerName,
            phone: finalPhone,
            ordersCount: 1,
            totalSpent: orderAmount,
            lastOrderDate: orderDate,
            citiesSet: new Set([cityName]),
          });
        } else {
          existing.ordersCount += 1;
          existing.totalSpent += orderAmount;
          existing.citiesSet.add(cityName);
          if (new Date(orderDate) > new Date(existing.lastOrderDate)) {
            existing.lastOrderDate = orderDate;
            if (customerName && customerName !== "عميل بادَم") {
              existing.name = customerName;
            }
          }
        }
      }

      if (chunk.length < chunkSize) break;
      offset += chunkSize;
    }

    const allCustomers: CustomerAgg[] = [];
    let vipCount = 0;
    let loyalCount = 0;
    let totalRevenue = 0;

    customerMap.forEach((data) => {
      let tier: "vip" | "loyal" | "new" = "new";
      if (data.totalSpent >= 400 || data.ordersCount >= 4) {
        tier = "vip";
        vipCount++;
      } else if (data.ordersCount > 1 || data.totalSpent >= 200) {
        tier = "loyal";
        loyalCount++;
      }
      totalRevenue += data.totalSpent;

      allCustomers.push({
        phone: data.phone,
        name: data.name,
        ordersCount: data.ordersCount,
        totalSpent: Number(data.totalSpent.toFixed(2)),
        lastOrderDate: data.lastOrderDate,
        cities: Array.from(data.citiesSet),
        tier,
      });
    });

    const filtered = allCustomers.filter((c) => {
      const matchSearch =
        !search ||
        c.name.toLowerCase().includes(search) ||
        c.phone.includes(search) ||
        c.cities.some((city) => city.toLowerCase().includes(search));
      const matchTier = tierFilter === "all" || c.tier === tierFilter;
      return matchSearch && matchTier;
    });

    filtered.sort((a, b) => {
      if (sortBy === "spent") return b.totalSpent - a.totalSpent;
      if (sortBy === "orders") return b.ordersCount - a.ordersCount;
      return new Date(b.lastOrderDate).getTime() - new Date(a.lastOrderDate).getTime();
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    const paginated = filtered.slice(start, start + pageSize);

    return NextResponse.json({
      customers: paginated,
      total,
      page: safePage,
      pageSize,
      totalPages,
      stats: {
        total: allCustomers.length,
        vip: vipCount,
        loyal: loyalCount,
        avgSpend: allCustomers.length > 0 ? Number((totalRevenue / allCustomers.length).toFixed(2)) : 0,
      },
    });
  } catch (err) {
    console.error("Admin customers GET error:", err);
    return NextResponse.json({ error: "تعذر تحميل دليل العملاء." }, { status: 500 });
  }
}
