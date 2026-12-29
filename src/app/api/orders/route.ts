import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit, RATE_LIMITS, rateLimitExceededResponse } from "@/lib/rateLimit";
import { normalizeSaPhone } from "@/lib/phoneUtils";
import {
  createVipCookieToken,
  VIP_CUSTOMER_COOKIE,
  VIP_COOKIE_MAX_AGE,
} from "@/lib/vipCookie";
import { sendAdminNewOrderPush } from "@/lib/webPush";

const SAUDI_CITIES = ["الرياض"];
const MAX_CART_ITEMS = 50;
const MAX_ITEM_QUANTITY = 99;
const DELIVERY_FEE_SAR = 35;

interface WeightPrices {
  quarter?: number | string;
  half?: number | string;
  kilo?: number | string;
}

interface DbProduct {
  id: string | number;
  title_ar?: string | null;
  base_price?: number | string | null;
  price?: number | string | null;
  price_250g?: number | string | null;
  price_500g?: number | string | null;
  price_1kg?: number | string | null;
  weight_prices?: WeightPrices | string | null;
  has_weights?: boolean | null;
  is_available?: boolean | null;
}

interface DbBoxTier {
  id: string;
  price?: number | string | null;
  capacity?: number | null;
  name_ar?: string | null;
  is_active?: boolean | null;
}

interface CartSubItemInput {
  productId?: string | number;
  id?: string | number;
  quantity?: number | string;
}

interface CartItemInput {
  id?: string | number;
  type?: string;
  tierId?: string;
  title?: string;
  portion?: string;
  portionNote?: string;
  quantity?: number | string;
  items?: CartSubItemInput[];
}

interface VerifiedOrderItem {
  title: string;
  portion?: string;
  portionNote?: string;
  quantity: number;
  price: number;
  is_custom_box?: boolean;
}

function toPositiveNumber(val: unknown): number | null {
  const num = Number(val);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parsePositiveInt(val: unknown, max = MAX_ITEM_QUANTITY): number | null {
  const num = Number(val);
  if (!Number.isInteger(num) || num < 1 || num > max) return null;
  return num;
}

function parseWeightPrices(raw: unknown): WeightPrices | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as WeightPrices) : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object") {
    return raw as WeightPrices;
  }
  return null;
}

function getProductBaseUnitPrice(dbProduct: DbProduct): number {
  const weights = parseWeightPrices(dbProduct.weight_prices);
  return (
    toPositiveNumber(weights?.quarter) ??
    toPositiveNumber(dbProduct.price_250g) ??
    toPositiveNumber(dbProduct.base_price) ??
    toPositiveNumber(dbProduct.price) ??
    0
  );
}

function generateSecureOrderId(): string {
  const timeFragment = Date.now().toString(36).toUpperCase().slice(-5);
  const randomFragment = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `BDM-${timeFragment}-${randomFragment}`;
}

export async function POST(req: NextRequest) {
  try {
    const rl = await checkRateLimit(req, RATE_LIMITS.orders);
    if (!rl.allowed) {
      return rateLimitExceededResponse(rl.retryAfterSeconds);
    }

    const supabase = getSupabaseAdmin();
    const body = await req.json();
    const {
      customerName,
      phone,
      city,
      district,
      street,
      notes,
      mapsLink,
      isGift,
      recipientName,
      giftMessage,
      deliveryMode,
      paymentMethod,
      appliedCouponCode,
      cart,
      idempotencyKey: bodyIdempotencyKey,
    } = body as {
      customerName?: string;
      phone?: string;
      city?: string;
      district?: string;
      street?: string;
      notes?: string;
      mapsLink?: string;
      isGift?: boolean;
      recipientName?: string;
      giftMessage?: string;
      deliveryMode?: string;
      paymentMethod?: string;
      appliedCouponCode?: string;
      cart?: CartItemInput[];
      idempotencyKey?: string;
    };

    const headerIdempotencyKey = req.headers.get("x-idempotency-key")?.trim();
    const idempotencyKey = (headerIdempotencyKey || bodyIdempotencyKey?.trim() || "").slice(0, 128) || null;

    // 1. التحقق من صحة المدخلات الأساسية
    if (!customerName?.trim() || !phone?.trim()) {
      return NextResponse.json({ error: "بيانات العميل غير مكتملة." }, { status: 400 });
    }

    if (deliveryMode !== "delivery" && deliveryMode !== "pickup") {
      return NextResponse.json({ error: "يرجى اختيار طريقة استلام صالحة (توصيل أو استلام من الفرع)." }, { status: 400 });
    }

    if (deliveryMode === "delivery") {
      if (!city || !SAUDI_CITIES.includes(city.trim())) {
        return NextResponse.json({ error: "التوصيل متاح حالياً داخل مدينة الرياض فقط." }, { status: 400 });
      }
      if (!district?.trim() || !street?.trim()) {
        return NextResponse.json({ error: "يرجى إدخال تفاصيل العنوان والحي بدقة." }, { status: 400 });
      }
    }

    if (!Array.isArray(cart) || cart.length === 0) {
      return NextResponse.json({ error: "السلة فارغة." }, { status: 400 });
    }

    if (cart.length > MAX_CART_ITEMS) {
      return NextResponse.json({ error: "تجاوزت الحد الأقصى لعدد الأصناف في الطلب الواحد." }, { status: 400 });
    }

    // 2. تجميع المعرّفات لجلب جميع المنتجات ومقاسات البوكسات باستعلامات مجمّعة (حل مشكلة N+1)
    const productIdsSet = new Set<string>();
    const tierIdsSet = new Set<string>();

    for (const item of cart) {
      const qty = parsePositiveInt(item?.quantity);
      if (!qty) {
        return NextResponse.json({ error: "كمية أحد الأصناف غير صالحة." }, { status: 400 });
      }

      const isCustomBox = item.type === "custom_box" || Boolean(item.tierId);
      if (isCustomBox) {
        if (!item.tierId || typeof item.tierId !== "string" || !item.tierId.trim()) {
          return NextResponse.json({ error: "بيانات مقاس البوكس المخصص غير صالحة." }, { status: 400 });
        }
        tierIdsSet.add(item.tierId.trim());

        if (Array.isArray(item.items)) {
          for (const sub of item.items) {
            const subPid = sub?.productId ?? sub?.id;
            if (subPid !== undefined && subPid !== null && String(subPid).trim()) {
              productIdsSet.add(String(subPid).trim());
            }
          }
        }
      } else {
        if (item.id === undefined || item.id === null || !String(item.id).trim()) {
          return NextResponse.json({ error: "أحد الأصناف في السلة لا يحتوي على معرّف صالح." }, { status: 400 });
        }
        productIdsSet.add(String(item.id).trim());
      }
    }

    const productIds = Array.from(productIdsSet);
    const tierIds = Array.from(tierIdsSet);

    // جلب إعدادات البوكسات + المنتجات + المقاسات بالتوازي (بحد أقصى 3 استعلامات مهما كان حجم السلة)
    const [boxSettingsRes, productsRes, tiersRes] = await Promise.all([
      tierIds.length > 0
        ? supabase
            .from("box_builder_settings")
            .select("pricing_mode, packaging_fee, is_enabled")
            .eq("id", "default")
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      productIds.length > 0
        ? supabase
            .from("products")
            .select("id, title_ar, base_price, weight_prices, has_weights, is_available")
            .in("id", productIds)
        : Promise.resolve({ data: [] as DbProduct[], error: null }),
      tierIds.length > 0
        ? supabase
            .from("custom_box_tiers")
            .select("id, price, capacity, name_ar, is_active")
            .in("id", tierIds)
        : Promise.resolve({ data: [] as DbBoxTier[], error: null }),
    ]);

    if (productsRes.error) {
      if (productsRes.error.code === "22P02") {
        return NextResponse.json(
          { error: "أحد معرّفات المنتجات في السلة غير صالح." },
          { status: 400 }
        );
      }
      throw productsRes.error;
    }
    if (tiersRes.error) {
      if (tiersRes.error.code === "22P02") {
        return NextResponse.json(
          { error: "معرّف مقاس البوكس المخصص غير صالح." },
          { status: 400 }
        );
      }
      throw tiersRes.error;
    }

    const productsMap = new Map<string, DbProduct>();
    for (const p of (productsRes.data || []) as DbProduct[]) {
      productsMap.set(String(p.id), p);
    }

    const tiersMap = new Map<string, DbBoxTier>();
    for (const t of (tiersRes.data || []) as DbBoxTier[]) {
      tiersMap.set(String(t.id), t);
    }

    const boxSettings = boxSettingsRes.data;
    const isDynamicBoxPricing = boxSettings?.pricing_mode === "dynamic";
    const boxPackagingFee = Math.max(0, Number(boxSettings?.packaging_fee) || 0);

    // 3. التحقق الصارم من أسعار المنتجات والبوكسات من قاعدة البيانات فقط
    let verifiedSubtotal = 0;
    const verifiedItems: VerifiedOrderItem[] = [];

    for (const item of cart) {
      const quantity = parsePositiveInt(item.quantity)!;
      const isCustomBox = item.type === "custom_box" || Boolean(item.tierId);

      if (isCustomBox) {
        if (boxSettings && boxSettings.is_enabled === false) {
          return NextResponse.json(
            { error: "عذراً، خدمة البوكسات المخصصة متوقفة مؤقتاً." },
            { status: 400 }
          );
        }

        const tierId = String(item.tierId || "").trim();
        const tierData = tiersMap.get(tierId);

        if (!tierData || tierData.is_active === false) {
          return NextResponse.json(
            { error: "مقاس البوكس المخصص غير موجود أو غير متاح حالياً." },
            { status: 400 }
          );
        }

        let officialBoxPrice = 0;

        if (isDynamicBoxPricing) {
          // في التسعير الديناميكي: تجاهل تماماً أي unitPrice قادم من العميل وحساب السعر من جدول products فقط
          if (!Array.isArray(item.items) || item.items.length === 0) {
            return NextResponse.json(
              { error: "يرجى اختيار أصناف البوكس المخصص قبل إتمام الطلب." },
              { status: 400 }
            );
          }

          let dynamicSum = 0;
          for (const subItem of item.items) {
            const subQty = parsePositiveInt(subItem?.quantity);
            const subPid = String(subItem?.productId ?? subItem?.id ?? "").trim();

            if (!subQty || !subPid) {
              return NextResponse.json(
                { error: "أحد الأصناف داخل البوكس المخصص غير صالح." },
                { status: 400 }
              );
            }

            const dbSubProduct = productsMap.get(subPid);
            if (!dbSubProduct) {
              return NextResponse.json(
                { error: "أحد الأصناف المختارة داخل البوكس غير موجود في المتجر." },
                { status: 400 }
              );
            }

            if (dbSubProduct.is_available === false) {
              return NextResponse.json(
                { error: `عذراً، الصنف (${dbSubProduct.title_ar || subPid}) داخل البوكس غير متوفر حالياً.` },
                { status: 400 }
              );
            }

            const dbUnitPrice = getProductBaseUnitPrice(dbSubProduct);
            if (dbUnitPrice <= 0) {
              return NextResponse.json(
                { error: `تعذر تحديد السعر الرسمي للصنف (${dbSubProduct.title_ar || subPid}).` },
                { status: 400 }
              );
            }

            dynamicSum += dbUnitPrice * subQty;
          }

          officialBoxPrice = Number((dynamicSum + boxPackagingFee).toFixed(2));
        } else {
          // في التسعير الثابت: الاعتماد حصراً على سعر المقاس في custom_box_tiers
          officialBoxPrice = toPositiveNumber(tierData.price) ?? 0;
        }

        if (officialBoxPrice <= 0) {
          return NextResponse.json(
            { error: "سعر البوكس المخصص غير صالح، يرجى إعادة تشكيله." },
            { status: 400 }
          );
        }

        const boxPortionText = item.portionNote || item.portion || "تشكيلة مخصصة";

        verifiedSubtotal += officialBoxPrice * quantity;
        verifiedItems.push({
          title: tierData.name_ar || item.title || "بوكس مخصص",
          portion: boxPortionText,
          portionNote: boxPortionText,
          quantity,
          price: officialBoxPrice,
          is_custom_box: true,
        });
      } else {
        const dbProduct = productsMap.get(String(item.id).trim());

        if (!dbProduct) {
          return NextResponse.json(
            { error: `المنتج (${item.title || item.id}) غير موجود في قائمة المتجر.` },
            { status: 400 }
          );
        }

        if (dbProduct.is_available === false) {
          return NextResponse.json(
            { error: `عذراً، منتج (${dbProduct.title_ar || item.title}) غير متوفر حالياً بالمخزون.` },
            { status: 400 }
          );
        }

        // ⚖️ قراءة أسعار الأوزان من weight_prices (المطابقة لـ ProductsManager.tsx)
        const hasWeights = dbProduct.has_weights !== false;
        const weightPrices = parseWeightPrices(dbProduct.weight_prices);
        const dbBase =
          toPositiveNumber(dbProduct.base_price) ??
          toPositiveNumber(dbProduct.price) ??
          toPositiveNumber(dbProduct.price_250g) ??
          0;

        let officialPrice = 0;
        let finalPortionName: string | undefined = undefined;

        if (hasWeights) {
          const quarterPrice =
            toPositiveNumber(weightPrices?.quarter) ??
            toPositiveNumber(dbProduct.price_250g) ??
            dbBase;
          const halfPrice =
            toPositiveNumber(weightPrices?.half) ??
            toPositiveNumber(dbProduct.price_500g) ??
            quarterPrice * 2;
          const kiloPrice =
            toPositiveNumber(weightPrices?.kilo) ??
            toPositiveNumber(dbProduct.price_1kg) ??
            quarterPrice * 4;

          const rawPortion = String(item.portionNote || item.portion || "");
          const isHalfKilo = /نصف|500|half/i.test(rawPortion);
          const isOneKilo =
            /(1\s*كجم|1\s*كيلو|كيلو|1000|1\s*kg|kilo)/i.test(rawPortion) &&
            !/ربع|نصف/i.test(rawPortion);

          if (isHalfKilo) {
            officialPrice = halfPrice;
            finalPortionName = "نصف كيلو (500g)";
          } else if (isOneKilo) {
            officialPrice = kiloPrice;
            finalPortionName = "1 كيلو (1000g)";
          } else {
            officialPrice = quarterPrice;
            finalPortionName = item.portionNote || item.portion || "ربع كيلو (250g)";
          }
        } else {
          // ☕ منتج فردي / بالحبة
          officialPrice =
            toPositiveNumber(dbProduct.base_price) ??
            toPositiveNumber(dbProduct.price) ??
            0;
          finalPortionName = undefined;
        }

        if (officialPrice <= 0) {
          return NextResponse.json(
            { error: `تعذر تحديد السعر الرسمي للمنتج (${dbProduct.title_ar || item.title}).` },
            { status: 400 }
          );
        }

        verifiedSubtotal += officialPrice * quantity;
        verifiedItems.push({
          title: dbProduct.title_ar || item.title || "صنف فاخر",
          portion: finalPortionName,
          portionNote: finalPortionName || "",
          quantity,
          price: Number(officialPrice.toFixed(2)),
        });
      }
    }

    verifiedSubtotal = Number(verifiedSubtotal.toFixed(2));
    if (verifiedSubtotal <= 0) {
      return NextResponse.json({ error: "إجمالي قيمة الطلب غير صالح." }, { status: 400 });
    }

    // 4. تجهيز الملاحظات ورسوم التوصيل ورقم الطلب الآمن
    const deliveryFee = deliveryMode === "delivery" ? DELIVERY_FEE_SAR : 0;
    const safeMapsLink =
      mapsLink &&
      deliveryMode === "delivery" &&
      /^https:\/\/(www\.)?google\.com\/maps\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(mapsLink.trim())
        ? mapsLink.trim()
        : "";

    const baseNotes = [
      deliveryMode === "pickup" ? "[استلام من الفرع]" : "[توصيل للمنزل]",
      notes?.trim(),
      safeMapsLink ? `[GPS: ${safeMapsLink}]` : "",
    ]
      .filter(Boolean)
      .join(" | ");

    const generatedId = generateSecureOrderId();
    const paymentMethodLabel = paymentMethod === "bank_transfer" ? "تحويل بنكي" : "نقداً عند الاستلام";

    // 5. تنفيذ حفظ الطلب وتطبيق الكوبون ذرياً (Atomic RPC مع حماية Race Condition و Idempotency)
    const { data: rpcResult, error: rpcError } = await supabase.rpc("place_order_atomic", {
      p_order_id: generatedId,
      p_idempotency_key: idempotencyKey,
      p_customer_name: customerName.trim(),
      p_customer_phone: phone.trim(),
      p_city: deliveryMode === "delivery" ? city!.trim() : "استلام من الفرع",
      p_district: deliveryMode === "delivery" ? district!.trim() : "الفرع الرئيسي",
      p_street: deliveryMode === "delivery" ? street!.trim() : "استلام مباشر",
      p_notes: baseNotes,
      p_is_gift: Boolean(isGift),
      p_recipient_name: isGift ? recipientName?.trim() || null : null,
      p_gift_message: isGift ? giftMessage?.trim() || null : null,
      p_items: verifiedItems,
      p_subtotal: verifiedSubtotal,
      p_delivery_fee: deliveryFee,
      p_payment_method: paymentMethodLabel,
      p_coupon_code: appliedCouponCode?.trim() || null,
    });

    if (rpcError) {
      const rpcMsg = String(rpcError.message || "");
      const couponMarker = "COUPON_INVALID:";
      const markerIndex = rpcMsg.indexOf(couponMarker);
      if (markerIndex !== -1) {
        const cleanArabicReason =
          rpcMsg.slice(markerIndex + couponMarker.length).trim() ||
          "كود الخصم غير صالح أو لم يعد مستوفياً للشروط.";
        return NextResponse.json({ error: cleanArabicReason }, { status: 400 });
      }

      console.error("place_order_atomic RPC error:", rpcError);
      return NextResponse.json(
        { error: "تعذر إتمام الطلب حالياً، يرجى المحاولة مرة أخرى." },
        { status: 500 }
      );
    }

    const resultData = rpcResult as {
      already_exists?: boolean;
      order_id: string;
      subtotal: number;
      discount: number;
      delivery_fee: number;
      final_total: number;
      items: VerifiedOrderItem[];
    };

    // 🔔 إرسال إشعار Web Push فوري للأدمن + تحديث عدّاد الأيقونة (بشكل آمن غير معطّل)
    if (!resultData.already_exists) {
      try {
        const { count: pendingCount } = await supabase
          .from("orders")
          .select("id", { count: "exact", head: true })
          .or("status.is.null,status.eq.pending");

        await sendAdminNewOrderPush({
          orderNumber: resultData.order_id,
          customerName: customerName.trim(),
          totalAmount: Number(resultData.final_total),
          pendingCount: pendingCount ?? 1,
        });
      } catch (pushErr) {
        console.warn("Admin new-order push failed:", pushErr);
      }
    }

    const response = NextResponse.json({
      success: true,
      orderId: resultData.order_id,
      duplicate: Boolean(resultData.already_exists),
      financials: {
        subtotal: Number(resultData.subtotal),
        deliveryFee: Number(resultData.delivery_fee),
        discount: Number(resultData.discount),
        finalTotal: Number(resultData.final_total),
      },
      verifiedItems: Array.isArray(resultData.items) ? resultData.items : verifiedItems,
    });

    const vipToken = createVipCookieToken(normalizeSaPhone(phone.trim()));
    if (vipToken) {
      response.cookies.set(VIP_CUSTOMER_COOKIE, vipToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: VIP_COOKIE_MAX_AGE,
      });
    }

    return response;
  } catch (error: unknown) {
    console.error("Order creation error:", error);
    return NextResponse.json(
      { error: "حدث خطأ غير متوقع أثناء معالجة الطلب، يرجى المحاولة لاحقاً." },
      { status: 500 }
    );
  }
}
