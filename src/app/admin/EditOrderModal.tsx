"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  Truck,
  Store,
  User,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Calculator,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  PackagePlus,
} from "lucide-react";
import { calculateOrderFinancials, formatCurrency } from "@/lib/orderPricing";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";
import type { AdminOrder, OrderItem } from "./OrdersManager";
import type { ProductItem } from "./ProductsManager";

interface EditOrderModalProps {
  order: AdminOrder;
  products: ProductItem[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface CatalogVariantOption {
  key: string;
  label: string;
  price: number;
}

const CANCEL_REASON_SHORTCUTS = [
  "طلب العميل الإلغاء",
  "استرجاع كلي",
  "طلب مكرر",
];

function extractCancelReason(notes?: string): string {
  if (!notes) return "";
  const match = notes.match(/\[سبب الإلغاء:\s*([^\]]+)\]/);
  return match ? match[1].trim() : "";
}

function stripCancelReasonTag(notes: string): string {
  return notes
    .replace(/\s*\|?\s*\[سبب الإلغاء:\s*[^\]]+\]/g, "")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .trim();
}

function normalizeStatusForSelect(status?: string): string {
  const s = String(status || "pending").trim().toLowerCase();
  if (s === "delivering" || s === "completed" || s === "cancelled") return s;
  return "pending";
}

function getStatusBadgeInfo(status: string): { label: string; cls: string } {
  switch (status) {
    case "delivering":
      return { label: "🚚 مع المندوب", cls: "bg-blue-500/20 text-blue-100 border-blue-300/40" };
    case "completed":
      return { label: "✅ مكتمل ومسلم", cls: "bg-emerald-500/20 text-emerald-100 border-emerald-300/40" };
    case "cancelled":
      return { label: "❌ ملغي / مسترجع", cls: "bg-rose-500/25 text-rose-100 border-rose-300/40" };
    case "pending":
    default:
      return { label: "📦 استلام الطلب", cls: "bg-[#E5C058]/20 text-[#E5C058] border-[#E5C058]/40" };
  }
}

function getProductVariants(product: ProductItem): CatalogVariantOption[] {
  const hasWeights = product.has_weights !== false;
  const base = Number(product.base_price) || 0;

  if (!hasWeights) {
    return [{ key: "unit", label: "قطعة / عبوة", price: Number(base.toFixed(2)) }];
  }

  const wp = product.weight_prices;
  const quarter = Number(wp?.quarter) > 0 ? Number(wp?.quarter) : base;
  const half = Number(wp?.half) > 0 ? Number(wp?.half) : Number((quarter * 1.85).toFixed(2));
  const kilo = Number(wp?.kilo) > 0 ? Number(wp?.kilo) : Number((quarter * 3.5).toFixed(2));

  return [
    { key: "quarter", label: "ربع كيلو (250g)", price: Number(quarter.toFixed(2)) },
    { key: "half", label: "نصف كيلو (500g)", price: Number(half.toFixed(2)) },
    { key: "kilo", label: "1 كيلو (1000g)", price: Number(kilo.toFixed(2)) },
  ];
}

function syncFulfillmentTag(notes: string, mode: "delivery" | "pickup"): string {
  const cleaned = notes
    .replace(/\[(?:استلام من الفرع|توصيل للمنزل)\]/g, "")
    .replace(/\s*\|\s*\|\s*/g, " | ")
    .replace(/^\s*\|\s*|\s*\|\s*$/g, "")
    .trim();
  const tag = mode === "pickup" ? "[استلام من الفرع]" : "[توصيل للمنزل]";
  return cleaned ? `${tag} | ${cleaned}` : tag;
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({
  order,
  products,
  onClose,
  onSaved,
}) => {
  const { showToast } = useAdminFeedback();

  const initialFinancials = useMemo(() => calculateOrderFinancials(order), [order]);

  // 1. بيانات العميل وطريقة الاستلام/التوصيل
  const [fulfillmentMode, setFulfillmentMode] = useState<"delivery" | "pickup">(
    initialFinancials.isPickup ? "pickup" : "delivery"
  );
  const [customerName, setCustomerName] = useState(order.customer_name || "");
  const [customerPhone, setCustomerPhone] = useState(order.customer_phone || "");
  const [city, setCity] = useState(order.city || (initialFinancials.isPickup ? "استلام من الفرع" : "الرياض"));
  const [district, setDistrict] = useState(order.district || "");
  const [street, setStreet] = useState(order.street || "");
  const [notes, setNotes] = useState(stripCancelReasonTag(order.notes || ""));

  // 2. إدارة أصناف الطلب
  const [items, setItems] = useState<OrderItem[]>(() =>
    Array.isArray(order.items)
      ? order.items.map((it) => ({
          ...it,
          title: it.title || "صنف فاخر",
          price: Number(it.price) || 0,
          quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
        }))
      : []
  );

  // إضافة صنف من الكتالوج
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || "");
  const [selectedVariantKey, setSelectedVariantKey] = useState<string>("");

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0] || null,
    [products, selectedProductId]
  );

  const availableVariants = useMemo(
    () => (selectedProduct ? getProductVariants(selectedProduct) : []),
    [selectedProduct]
  );

  const activeVariant = useMemo(
    () =>
      availableVariants.find((v) => v.key === selectedVariantKey) ||
      availableVariants[0] ||
      null,
    [availableVariants, selectedVariantKey]
  );

  // 3. الملخص المالي والحالة والإلغاء
  const [discountInput, setDiscountInput] = useState<string>(
    initialFinancials.discount > 0 ? String(initialFinancials.discount) : "0"
  );
  const [deliveryFeeInput, setDeliveryFeeInput] = useState<string>(
    String(initialFinancials.deliveryFee)
  );
  const [useManualTotal, setUseManualTotal] = useState<boolean>(false);
  const [manualTotalInput, setManualTotalInput] = useState<string>(
    String(initialFinancials.finalTotal)
  );
  const [status, setStatus] = useState<string>(normalizeStatusForSelect(order.status));
  const [cancelReason, setCancelReason] = useState<string>(extractCancelReason(order.notes));
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // إغلاق بمفتاح Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  const subtotal = useMemo(() => {
    const sum = items.reduce((acc, it) => {
      return acc + (Number(it.price) || 0) * Math.max(1, Number(it.quantity) || 1);
    }, 0);
    return Number(sum.toFixed(2));
  }, [items]);

  const parsedDiscount = Math.max(0, Number(discountInput) || 0);
  const parsedDeliveryFee = Math.max(0, Number(deliveryFeeInput) || 0);
  const autoFinalTotal = Number(Math.max(0, subtotal - parsedDiscount + parsedDeliveryFee).toFixed(2));
  const effectiveFinalTotal = useManualTotal
    ? Number(Math.max(0, Number(manualTotalInput) || 0).toFixed(2))
    : autoFinalTotal;

  const handleModeSwitch = (nextMode: "delivery" | "pickup") => {
    setFulfillmentMode(nextMode);
    setNotes((prev) => syncFulfillmentTag(prev, nextMode));

    if (nextMode === "pickup") {
      setCity("استلام من الفرع");
      setDistrict("الفرع الرئيسي");
      setStreet("استلام مباشر");
      setDeliveryFeeInput("0");
    } else {
      if (!city || city.includes("استلام") || city.includes("الفرع")) {
        setCity("الرياض");
      }
      if (district === "الفرع الرئيسي") setDistrict("");
      if (street === "استلام مباشر") setStreet("");
      if (Number(deliveryFeeInput) === 0) {
        setDeliveryFeeInput("35");
      }
    }
  };

  const handleItemQuantityDelta = (index: number, delta: number) => {
    setItems((prev) =>
      prev.map((it, i) =>
        i === index ? { ...it, quantity: Math.max(1, (Number(it.quantity) || 1) + delta) } : it
      )
    );
  };

  const handleRemoveItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCatalogItem = () => {
    if (!selectedProduct || !activeVariant) {
      showToast("يرجى اختيار منتج ووزن صالح أولاً.", "error");
      return;
    }

    const portionLabel = activeVariant.label;
    setItems((prev) => {
      const existingIdx = prev.findIndex(
        (it) =>
          it.title === selectedProduct.title_ar &&
          (it.portion || it.portionNote || "") === portionLabel
      );
      if (existingIdx !== -1) {
        return prev.map((it, i) =>
          i === existingIdx ? { ...it, quantity: (Number(it.quantity) || 1) + 1 } : it
        );
      }
      return [
        ...prev,
        {
          id: selectedProduct.id,
          title: selectedProduct.title_ar,
          price: activeVariant.price,
          quantity: 1,
          portion: portionLabel,
          portionNote: portionLabel,
          image: selectedProduct.image_url || undefined,
        },
      ];
    });
    showToast(`تمت إضافة "${selectedProduct.title_ar}" إلى الطلب`, "success");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!customerName.trim() || !customerPhone.trim()) {
      showToast("يرجى إدخال اسم العميل ورقم الجوال.", "error");
      return;
    }

    if (items.length === 0 && status !== "cancelled") {
      showToast("لا يمكن حفظ طلب نشط بدون أصناف. أضف صنفاً أو اختر حالة ملغي / مسترجع.", "error");
      return;
    }

    setIsSaving(true);
    try {
      let finalNotes = syncFulfillmentTag(stripCancelReasonTag(notes), fulfillmentMode);
      if (status === "cancelled" && cancelReason.trim()) {
        finalNotes = finalNotes
          ? `${finalNotes} | [سبب الإلغاء: ${cancelReason.trim()}]`
          : `[سبب الإلغاء: ${cancelReason.trim()}]`;
      }

      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: order.id,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          city: city.trim(),
          district: district.trim(),
          street: street.trim(),
          items: items.map((it) => ({
            ...it,
            title: String(it.title || "صنف فاخر").trim(),
            price: Number((Number(it.price) || 0).toFixed(2)),
            quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
          })),
          subtotal,
          discount_amount: Number(parsedDiscount.toFixed(2)),
          delivery_fee: Number(parsedDeliveryFee.toFixed(2)),
          total_amount: effectiveFinalTotal,
          status,
          notes: finalNotes,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "تعذر حفظ تعديلات الطلب.");
      }

      await onSaved();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "حدث خطأ أثناء التحديث";
      showToast("حدث خطأ أثناء التحديث: " + msg, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const badgeInfo = getStatusBadgeInfo(status);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-order-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        className="bg-[#FAF5ED] w-full max-w-3xl rounded-3xl overflow-hidden shadow-2xl border border-[#C59B27]/40 text-[#2D2321] flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* الترويسة العنابية المتدرجة */}
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 sm:px-6 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="edit-order-modal-title" className="text-sm sm:text-base font-black text-white">
                تعديل الطلب <span className="font-mono text-[#E5C058]">#{order.id}</span>
              </h3>
              <span className={`text-[10.5px] font-black px-2.5 py-0.5 rounded-full border ${badgeInfo.cls}`}>
                {badgeInfo.label}
              </span>
            </div>
            <p className="text-[11px] text-stone-300 font-semibold mt-0.5">
              تعديل بيانات العميل، الأصناف، الاسترجاع الجزئي/الكلي، والحساب المالي التلقائي
            </p>
          </div>

          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="إغلاق نافذة التعديل"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* المحتوى القابل للتمرير (3 بطاقات بيضاء هندسية) */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto overscroll-contain flex-1">
            {/* 🟦 البطاقة 1: بيانات العميل وطريقة الاستلام/التوصيل */}
            <section className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 text-[#4A0E17] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </span>
                  <h4 className="text-xs sm:text-sm font-black text-[#4A0E17]">
                    بيانات العميل وطريقة الاستلام
                  </h4>
                </div>

                {/* Segmented Toggle: توصيل للمنزل ⇄ استلام من الفرع */}
                <div className="grid grid-cols-2 bg-[#FAF5ED] p-1 rounded-xl border border-stone-200/80 gap-1">
                  <button
                    type="button"
                    onClick={() => handleModeSwitch("delivery")}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      fulfillmentMode === "delivery"
                        ? "bg-[#4A0E17] text-white shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>توصيل للمنزل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeSwitch("pickup")}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition ${
                      fulfillmentMode === "pickup"
                        ? "bg-emerald-700 text-white shadow-xs"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>استلام من الفرع</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">اسم العميل *:</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-bold focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">رقم الجوال *:</label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-mono font-bold text-right focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">المدينة:</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-bold focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">الحي:</label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-bold focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">الشارع وتفاصيل العنوان:</label>
                  <input
                    type="text"
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-bold focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">الملاحظات ورابط الموقع (GPS):</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/60 border border-stone-200 rounded-xl font-medium focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>
              </div>
            </section>

            {/* 🛍️ البطاقة 2: إدارة أصناف الطلب + إضافة صنف من الكتالوج */}
            <section className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-[#C59B27]/15 text-[#4A0E17] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className="text-xs sm:text-sm font-black text-[#4A0E17]">
                      أصناف الطلب ({items.length})
                    </h4>
                    <p className="text-[10.5px] text-stone-400 font-bold">
                      عدّل الكميات أو احذف صنفاً للاسترجاع الجزئي أو أضف صنفاً جديداً
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-black tabular-nums text-[#4A0E17] bg-[#FAF5ED] border border-[#C59B27]/40 px-2.5 py-1 rounded-xl">
                  {formatCurrency(subtotal)}
                </span>
              </div>

              {/* قائمة الأصناف الحالية */}
              {items.length === 0 ? (
                <div className="bg-[#FAF5ED]/70 border border-dashed border-stone-300 rounded-2xl p-5 text-center text-xs font-bold text-stone-500">
                  لا توجد أصناف حالياً في الطلب. أضف صنفاً من الكتالوج أدناه أو غيّر الحالة إلى ملغي / مسترجع.
                </div>
              ) : (
                <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden">
                  {items.map((it, idx) => {
                    const unitPrice = Number(it.price) || 0;
                    const qty = Math.max(1, Number(it.quantity) || 1);
                    const lineTotal = unitPrice * qty;

                    return (
                      <div
                        key={`${it.title}-${idx}`}
                        className="p-3 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white hover:bg-[#FAF5ED]/40 transition"
                      >
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-black text-stone-900 block truncate">
                            {it.title}
                          </span>
                          <div className="flex items-center gap-2 text-[10.5px] text-stone-500 font-bold mt-0.5 flex-wrap">
                            <span>{it.portion || it.portionNote || "الحجم القياسي الملكي"}</span>
                            <span>•</span>
                            <span className="font-mono tabular-nums">
                              سعر الوحدة: {unitPrice.toFixed(2)} ر.س
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                          {/* أزرار (+ / -) */}
                          <div className="inline-flex items-center bg-[#FAF5ED] border border-stone-200 rounded-xl overflow-hidden">
                            <button
                              type="button"
                              onClick={() => handleItemQuantityDelta(idx, -1)}
                              disabled={qty <= 1}
                              aria-label="تقليل الكمية"
                              className="w-8 h-8 flex items-center justify-center text-stone-700 hover:bg-stone-200/70 disabled:opacity-35 cursor-pointer transition"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono font-black tabular-nums text-[#4A0E17]">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleItemQuantityDelta(idx, 1)}
                              aria-label="زيادة الكمية"
                              className="w-8 h-8 flex items-center justify-center text-stone-700 hover:bg-stone-200/70 cursor-pointer transition"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="min-w-[5.25rem] text-left font-mono text-xs font-black tabular-nums text-[#4A0E17]">
                            {lineTotal.toFixed(2)} ر.س
                          </span>

                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            aria-label="حذف الصنف"
                            className="w-8 h-8 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/80 flex items-center justify-center cursor-pointer transition active:scale-95"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* إضافة صنف من الكتالوج */}
              {products.length > 0 && (
                <div className="bg-[#FAF5ED]/80 border border-[#C59B27]/35 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-[#4A0E17]">
                    <PackagePlus className="w-4 h-4 text-[#C59B27]" />
                    <span>إضافة صنف من كتالوج المتجر:</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
                    <div className="sm:col-span-5">
                      <select
                        value={selectedProduct?.id || ""}
                        onChange={(e) => {
                          setSelectedProductId(e.target.value);
                          setSelectedVariantKey("");
                        }}
                        className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 font-bold text-stone-800 focus:outline-hidden focus:border-[#4A0E17] cursor-pointer"
                      >
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title_ar}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-4">
                      <select
                        value={activeVariant?.key || ""}
                        onChange={(e) => setSelectedVariantKey(e.target.value)}
                        className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 font-bold text-stone-800 focus:outline-hidden focus:border-[#4A0E17] cursor-pointer"
                      >
                        {availableVariants.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label} — {v.price.toFixed(2)} ر.س
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleAddCatalogItem}
                        className="w-full h-full min-h-[38px] bg-[#4A0E17] hover:bg-[#32060B] text-white rounded-xl px-3 py-2 font-black flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition shadow-xs"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
                        <span>إضافة للطلب</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* 💰 البطاقة 3: الملخص المالي والحالة / الإلغاء والاسترجاع */}
            <section className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200/70 flex items-center justify-center shrink-0">
                    <Calculator className="w-4 h-4" />
                  </span>
                  <h4 className="text-xs sm:text-sm font-black text-[#4A0E17]">
                    الملخص المالي وحالة الطلب
                  </h4>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-[#FAF5ED]/80 border border-stone-200/80 rounded-xl p-3 flex flex-col justify-between">
                  <span className="text-[11px] font-bold text-stone-500">مجموع الأصناف (Subtotal)</span>
                  <span className="text-base font-mono font-black tabular-nums text-stone-900 mt-1">
                    {formatCurrency(subtotal)}
                  </span>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">الخصم / الكوبون:</label>
                  <NumericInput
                    allowDecimal
                    min={0}
                    suffix="ر.س"
                    value={discountInput}
                    onChange={setDiscountInput}
                    className="bg-[#FAF5ED]/60"
                    ariaLabel="الخصم أو الكوبون"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">رسوم التوصيل:</label>
                  <NumericInput
                    allowDecimal
                    min={0}
                    suffix="ر.س"
                    value={deliveryFeeInput}
                    onChange={setDeliveryFeeInput}
                    className="bg-[#FAF5ED]/60"
                    ariaLabel="رسوم التوصيل"
                  />
                </div>
              </div>

              {/* شريط الإجمالي الصافي + مفتاح التعديل اليدوي */}
              <div className="bg-gradient-to-l from-[#32060B]/5 via-[#C59B27]/10 to-[#FAF5ED] border border-[#C59B27]/40 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black text-[#4A0E17] block">
                      الإجمالي النهائي الصافي
                    </span>
                    <span className="text-[10.5px] font-bold text-stone-500">
                      مجموع الأصناف − الخصم + رسوم التوصيل
                    </span>
                  </div>
                  <span className="text-xl font-mono font-black tabular-nums text-[#4A0E17]">
                    {formatCurrency(effectiveFinalTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#C59B27]/25">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useManualTotal}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setUseManualTotal(checked);
                        if (checked) {
                          setManualTotalInput(String(autoFinalTotal));
                        }
                      }}
                      className="w-4 h-4 accent-[#4A0E17] rounded cursor-pointer"
                    />
                    <span>تعديل يدوي للإجمالي (مبلغ مخصص)</span>
                  </label>
                </div>

                {useManualTotal && (
                  <div className="max-w-xs">
                    <NumericInput
                      allowDecimal
                      min={0}
                      suffix="ر.س"
                      value={manualTotalInput}
                      onChange={setManualTotalInput}
                      className="bg-white"
                      ariaLabel="الإجمالي النهائي اليدوي"
                    />
                  </div>
                )}
              </div>

              {/* حالة الطلب */}
              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">حالة الطلب:</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FAF5ED]/70 border border-stone-200 rounded-xl font-black text-[#4A0E17] focus:outline-hidden focus:border-[#4A0E17] cursor-pointer"
                  >
                    <option value="pending">📦 استلام الطلب</option>
                    <option value="delivering">🚚 مع المندوب</option>
                    <option value="completed">✅ مكتمل ومسلم</option>
                    <option value="cancelled">❌ ملغي / مسترجع</option>
                  </select>
                </div>

                {/* صندوق الإلغاء والاسترجاع */}
                {status === "cancelled" && (
                  <div className="bg-rose-50/90 border border-rose-200 rounded-2xl p-4 space-y-3 animate-in fade-in duration-150">
                    <div className="flex items-start gap-2.5 text-rose-900">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <span className="font-black block text-xs">
                          إلغاء / استرجاع الطلب
                        </span>
                        <p className="text-[11px] font-bold text-rose-800/90 leading-relaxed">
                          سيتم استبعاد مبلغ هذا الطلب تلقائياً من صافي المبيعات في إحصائيات لوحة التحكم.
                        </p>
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-rose-950 mb-1">
                        سبب الإلغاء / الاسترجاع (يُحفظ في ملاحظات الطلب):
                      </label>
                      <input
                        type="text"
                        placeholder="اكتب السبب أو اختر من الاختصارات السريعة أدناه..."
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-white border border-rose-200 rounded-xl text-xs font-bold text-stone-800 focus:outline-hidden focus:border-rose-500"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {CANCEL_REASON_SHORTCUTS.map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setCancelReason(reason)}
                          className={`px-3 py-1 rounded-xl text-[11px] font-black border cursor-pointer transition active:scale-95 ${
                            cancelReason === reason
                              ? "bg-rose-600 text-white border-rose-600"
                              : "bg-white text-rose-800 border-rose-200 hover:bg-rose-100"
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* شريط الإجراءات السفلي */}
          <div className="bg-white px-5 sm:px-6 py-3.5 border-t border-stone-200/90 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-bold transition cursor-pointer active:scale-95 disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={`px-6 py-2.5 rounded-xl text-white text-xs font-black shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50 ${
                status === "cancelled"
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-[#4A0E17] hover:bg-[#32060B]"
              }`}
            >
              {isSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#E5C058]" />
              )}
              <span>
                {isSaving
                  ? "جاري الحفظ..."
                  : status === "cancelled"
                  ? "تأكيد الإلغاء وحفظ التعديلات"
                  : "حفظ التعديلات"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
