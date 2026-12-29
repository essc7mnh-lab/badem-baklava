"use client";

import React, { useState } from "react";
import {
  Printer,
  Phone,
  MapPin,
  User,
  Gift,
  ExternalLink,
  XCircle,
  Pencil,
  Truck,
  Store,
  MessageCircle,
  Copy,
  Check,
  Clock,
  Ticket,
} from "lucide-react";
import { calculateOrderFinancials, formatCurrency } from "@/lib/orderPricing";
import type { AdminOrder } from "./OrdersManager";

const TRUSTED_MAPS_REGEX = /^https:\/\/(www\.)?google\.com\/maps\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/;

function extractTrustedMapsLinks(notes?: string): string[] {
  if (!notes) return [];
  return notes
    .replace(/[\[\]|]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => TRUSTED_MAPS_REGEX.test(w));
}

function extractCouponCode(notes?: string): string | null {
  if (!notes) return null;
  const match = notes.match(/\[Coupon:\s*([^\]]+)\]/i);
  return match ? match[1].trim() : null;
}

function extractCleanCustomerNotes(notes?: string): string {
  if (!notes) return "";
  return notes
    .replace(/\[(?:استلام من الفرع|توصيل للمنزل)\]/g, "")
    .replace(/\[Coupon:\s*[^\]]+\]/gi, "")
    .replace(/\[GPS:\s*[^\]]+\]/gi, "")
    .replace(/\s*\|\s*/g, " ")
    .trim();
}

function formatArabicRiyadhDateTime(iso?: string): { timeStr: string; dateStr: string } {
  if (!iso) return { timeStr: "", dateStr: "" };
  const dateObj = new Date(iso);
  if (Number.isNaN(dateObj.getTime())) return { timeStr: "", dateStr: "" };

  const timeStr = new Intl.DateTimeFormat("ar-SA", {
    timeZone: "Asia/Riyadh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(dateObj)
    .replace("ص", "صباحاً")
    .replace("م", "مساءً");

  const dateStr = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    timeZone: "Asia/Riyadh",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dateObj);

  return { timeStr, dateStr };
}

function getStatusMeta(status?: string) {
  switch (status) {
    case "baking":
      return { step: 1, label: "📦 تم استلام الطلب", cls: "bg-amber-50 text-amber-900 border-amber-200" };
    case "delivering":
      return { step: 2, label: "🚚 مع المندوب", cls: "bg-blue-50 text-blue-800 border-blue-200" };
    case "completed":
      return { step: 3, label: "✅ مكتمل ومسلم", cls: "bg-emerald-50 text-emerald-800 border-emerald-200" };
    case "cancelled":
      return { step: 0, label: "❌ ملغي / مسترجع", cls: "bg-rose-50 text-rose-800 border-rose-200" };
    case "pending":
    default:
      return { step: 1, label: "⏳ قيد الانتظار", cls: "bg-amber-50 text-amber-800 border-amber-200" };
  }
}

interface OrderCardProps {
  order: AdminOrder;
  isCourierCopied: boolean;
  onUpdateStatus: (orderId: string, status: string) => void;
  onEdit: (order: AdminOrder) => void;
  onPrint: (order: AdminOrder) => void;
  onCancelOrder: (order: AdminOrder) => void;
  onCopyCourier: (order: AdminOrder) => void;
  onOpenWhatsApp: (order: AdminOrder) => void;
}

export const OrderCard: React.FC<OrderCardProps> = ({
  order: ord,
  isCourierCopied,
  onUpdateStatus,
  onEdit,
  onPrint,
  onCancelOrder,
  onCopyCourier,
  onOpenWhatsApp,
}) => {
  const [copiedId, setCopiedId] = useState(false);

  const isCancelled = ord.status === "cancelled";
  const statusMeta = getStatusMeta(ord.status);
  const fin = calculateOrderFinancials(ord);
  const { timeStr, dateStr } = formatArabicRiyadhDateTime(ord.created_at);
  const couponCode = ord.coupon_code?.trim() || extractCouponCode(ord.notes);
  const cleanNotes = extractCleanCustomerNotes(ord.notes);
  const trustedGpsLinks = extractTrustedMapsLinks(ord.notes);

  const selectStatusValue = !ord.status || ord.status === "baking" ? "pending" : ord.status;

  const steps = [
    { num: 1, key: "pending", label: "استلام الطلب" },
    { num: 2, key: "delivering", label: fin.isPickup ? "جاهز للاستلام" : "مع المندوب" },
    { num: 3, key: "completed", label: "مكتمل" },
  ];

  const handleCopyOrderId = () => {
    void navigator.clipboard?.writeText(ord.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  return (
    <article className="bg-white rounded-3xl border border-stone-200/90 shadow-sm overflow-hidden transition hover:border-[#C59B27]/60">
      {/* 1. الشريط الرقمي العلوي بهوية بادم واسم الموقع والتوقيت العربي */}
      <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#C59B27]/40">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* هوية الموقع + رقم الطلب */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2A0409] border border-[#E5C058]/60 overflow-hidden flex items-center justify-center shrink-0">
              <img src="/icon-192.png" alt="BADEM" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs font-black text-white">متجر بادَم</span>
                <span className="text-[10px] font-mono font-bold text-[#E5C058] bg-white/10 border border-[#E5C058]/30 px-2 py-0.5 rounded-full">
                  bademsa.com
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopyOrderId}
                title="نسخ رقم الطلب"
                className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-mono font-black text-[#FAF5ED] hover:text-[#E5C058] cursor-pointer transition"
              >
                <span>#{ord.id}</span>
                {copiedId ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-[#E5C058]" />
                )}
              </button>
            </div>
          </div>

          {/* التوقيت العربي الحقيقي (نظام 12 ساعة بتوقيت الرياض) */}
          {(timeStr || dateStr) && (
            <div className="flex items-center justify-between sm:justify-end gap-3 bg-black/25 px-3.5 py-2 rounded-2xl border border-[#C59B27]/30">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-xl bg-[#E5C058]/15 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                </span>
                <div>
                  <div className="text-xs font-black text-[#E5C058] leading-tight">{timeStr}</div>
                  <div className="text-[10px] text-stone-300 font-semibold">{dateStr}</div>
                </div>
              </div>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-white/10 text-stone-200 border border-white/10 shrink-0">
                توقيت السعودية
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 2. شريط الشارات + أزرار الكمبيوتر + شريط المراحل الرقمي */}
      <div className="bg-[#FAF5ED] px-4 sm:px-6 py-3.5 border-b border-stone-200/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className={`text-[11px] font-black px-2.5 py-1 rounded-full border ${statusMeta.cls}`}>
              {statusMeta.label}
            </span>

            <span
              className={`inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-full border ${
                fin.isPickup
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-blue-50 text-blue-800 border-blue-200"
              }`}
            >
              {fin.isPickup ? <Store className="w-3 h-3" /> : <Truck className="w-3 h-3" />}
              <span>{fin.isPickup ? "استلام من الفرع" : "توصيل للمنزل"}</span>
            </span>

            {couponCode && (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-black px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                <Ticket className="w-3 h-3 text-[#C59B27]" />
                <span>{couponCode}</span>
              </span>
            )}

            {ord.is_gift && (
              <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-[10px] font-black px-2.5 py-1 rounded-full border border-amber-300/60">
                <Gift className="w-3 h-3 text-amber-700" />
                <span>طلب إهداء ملكي</span>
              </span>
            )}
          </div>

          {/* أزرار العمليات على شاشة الكمبيوتر */}
          <div className="hidden md:flex items-center flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => onOpenWhatsApp(ord)}
              className="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition active:scale-95"
              title="مراسلة العميل بالواتساب بحالة الطلب"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>واتساب</span>
            </button>

            {!fin.isPickup && (
              <button
                type="button"
                onClick={() => onCopyCourier(ord)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition active:scale-95 border ${
                  isCourierCopied
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-200"
                }`}
                title="نسخ ملخص كامل لإرساله للمندوب"
              >
                {isCourierCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#C59B27]" />}
                <span>{isCourierCopied ? "تم النسخ!" : "بيانات المندوب"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onEdit({ ...ord })}
              className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition active:scale-95"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>تعديل</span>
            </button>

            <button
              type="button"
              onClick={() => onPrint(ord)}
              className="px-2.5 py-1.5 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-[11px] font-black flex items-center gap-1 text-stone-700 cursor-pointer transition active:scale-95"
            >
              <Printer className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>طباعة</span>
            </button>

            {!isCancelled && (
              <button
                type="button"
                onClick={() => onCancelOrder(ord)}
                className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition active:scale-95"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            )}

            <select
              value={selectStatusValue}
              onChange={(e) => onUpdateStatus(ord.id, e.target.value)}
              className="bg-white border border-stone-300 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-[#4A0E17] focus:outline-hidden cursor-pointer"
            >
              <option value="pending">📦 استلام الطلب</option>
              <option value="delivering">🚚 مع المندوب</option>
              <option value="completed">✅ مكتمل ومسلم</option>
              <option value="cancelled">❌ ملغي / مسترجع</option>
            </select>
          </div>
        </div>

        {/* شريط المراحل الرقمي التفاعلي */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          {steps.map((s) => {
            const done = s.num <= statusMeta.step;
            const isCurrent = s.num === statusMeta.step;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onUpdateStatus(ord.id, s.key)}
                className="text-right group cursor-pointer focus:outline-hidden"
                title={`تغيير الحالة إلى: ${s.label}`}
              >
                <div
                  className={`h-1.5 rounded-full transition-all ${
                    done ? "bg-gradient-to-l from-[#4A0E17] to-[#C59B27]" : "bg-stone-200 group-hover:bg-stone-300"
                  }`}
                />
                <div
                  className={`mt-1 flex items-center gap-1 text-[9px] sm:text-[11px] ${
                    isCurrent ? "font-black text-[#4A0E17]" : done ? "font-bold text-stone-700" : "font-medium text-stone-400"
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] font-mono shrink-0 ${
                      done ? "bg-[#4A0E17] text-[#E5C058]" : "bg-stone-200 text-stone-500"
                    }`}
                  >
                    {s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. جسم البطاقة */}
      <div className="p-4 sm:p-6 space-y-4">
        {/* بيانات العميل والعنوان */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-[#FAF5ED]/70 p-3.5 sm:p-4 rounded-2xl border border-stone-200/60 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-stone-900 font-black">
              <span className="w-6 h-6 rounded-lg bg-[#4A0E17]/10 text-[#4A0E17] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" />
              </span>
              <span>{ord.customer_name || "عميل بادَم"}</span>
            </div>
            <div className="flex items-center gap-2 text-stone-600 font-bold">
              <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <Phone className="w-3.5 h-3.5" />
              </span>
              <a href={`tel:${ord.customer_phone}`} dir="ltr" className="hover:underline font-mono text-stone-800">
                {ord.customer_phone}
              </a>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-stone-200/70 pt-2.5 md:border-t-0 md:pt-0 md:border-r md:border-stone-200/70 md:pr-3">
            <div className="flex items-start gap-2 text-stone-800 font-bold">
              <span className="w-6 h-6 rounded-lg bg-[#C59B27]/15 text-[#4A0E17] flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-3.5 h-3.5" />
              </span>
              <span className="leading-relaxed">
                {ord.city}، {ord.district} {ord.street ? `- ${ord.street}` : ""}
              </span>
            </div>

            {trustedGpsLinks.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {trustedGpsLinks.map((url, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-black text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg border border-blue-200 transition"
                  >
                    <span>📍 فتح موقع العميل (GPS)</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* تفاصيل كرت الإهداء */}
        {ord.is_gift && (ord.recipient_name || ord.gift_message) && (
          <div className="bg-amber-50/90 border border-amber-200/80 p-3.5 rounded-2xl text-xs space-y-1.5">
            <span className="font-black text-amber-900 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-amber-700" />
              <span>بيانات كرت الإهداء الملكي:</span>
            </span>
            {ord.recipient_name && (
              <p className="text-stone-700">
                <strong>اسم المُهدى إليه:</strong> {ord.recipient_name}
              </p>
            )}
            {ord.gift_message && (
              <p className="text-stone-700 bg-white/70 p-2.5 rounded-xl border border-amber-200/50 italic font-serif">
                &ldquo;{ord.gift_message}&rdquo;
              </p>
            )}
          </div>
        )}

        {/* قائمة المنتجات المطلوبة */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-stone-500">
              المنتجات المطلوبة ({Array.isArray(ord.items) ? ord.items.length : 0})
            </span>
            <span className="text-[10px] font-bold text-stone-400">فاتورة إلكترونية مفصّلة</span>
          </div>
          <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden bg-white">
            {Array.isArray(ord.items) &&
              ord.items.map((it, idx) => (
                <div
                  key={idx}
                  className="px-3.5 py-2.5 flex items-center justify-between text-xs hover:bg-[#FAF5ED]/40 transition gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-[#4A0E17] text-[#E5C058] font-black flex items-center justify-center text-xs font-mono shrink-0">
                      {it.quantity}
                    </span>
                    <div className="min-w-0">
                      <span className="font-black text-stone-900 block truncate">{it.title}</span>
                      <span className="text-[10px] text-stone-400 font-bold">
                        {it.portion || it.portionNote || "الحجم القياسي الملكي"}
                      </span>
                    </div>
                  </div>
                  <span className="font-black text-[#4A0E17] font-mono shrink-0">
                    {(Number(it.price || 0) * it.quantity).toFixed(2)} ر.س
                  </span>
                </div>
              ))}
          </div>
        </div>

        {/* ملاحظات العميل (بعد تنظيف الوسوم التقنية) */}
        {cleanNotes && (
          <div className="text-xs bg-amber-50/80 p-3 rounded-2xl border border-amber-200/60 text-amber-950 flex items-start gap-2">
            <span className="font-black shrink-0">ملاحظات العميل:</span>
            <span className="flex-1">{cleanNotes}</span>
          </div>
        )}

        {/* أزرار العمليات المخصصة لشاشة الجوال */}
        <div className="md:hidden space-y-2 pt-1">
          <select
            value={selectStatusValue}
            onChange={(e) => onUpdateStatus(ord.id, e.target.value)}
            className="w-full bg-[#FAF5ED] border border-[#4A0E17]/25 rounded-xl px-3 py-2 text-xs font-black text-[#4A0E17] focus:outline-hidden cursor-pointer"
          >
            <option value="pending">📦 الحالة: استلام الطلب</option>
            <option value="delivering">🚚 الحالة: مع المندوب</option>
            <option value="completed">✅ الحالة: مكتمل ومسلم</option>
            <option value="cancelled">❌ الحالة: ملغي / مسترجع</option>
          </select>

          <div
            className={`grid ${
              !fin.isPickup && !isCancelled
                ? "grid-cols-5"
                : fin.isPickup && isCancelled
                ? "grid-cols-3"
                : "grid-cols-4"
            } gap-1.5`}
          >
            <button
              type="button"
              onClick={() => onOpenWhatsApp(ord)}
              className="py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-[10px] font-black flex flex-col items-center gap-0.5 cursor-pointer active:scale-95"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
              <span>واتساب</span>
            </button>

            {!fin.isPickup && (
              <button
                type="button"
                onClick={() => onCopyCourier(ord)}
                className={`py-2 rounded-xl text-[10px] font-black flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 border ${
                  isCourierCopied
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-amber-50 text-amber-900 border-amber-200"
                }`}
              >
                {isCourierCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-[#C59B27]" />}
                <span>{isCourierCopied ? "نُسخ" : "مندوب"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onEdit({ ...ord })}
              className="py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-[10px] font-black flex flex-col items-center gap-0.5 cursor-pointer active:scale-95"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>تعديل</span>
            </button>

            <button
              type="button"
              onClick={() => onPrint(ord)}
              className="py-2 bg-white text-stone-700 border border-stone-200 rounded-xl text-[10px] font-black flex flex-col items-center gap-0.5 cursor-pointer active:scale-95"
            >
              <Printer className="w-3.5 h-3.5 text-[#C59B27]" />
              <span>طباعة</span>
            </button>

            {!isCancelled && (
              <button
                type="button"
                onClick={() => onCancelOrder(ord)}
                className="py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-[10px] font-black flex flex-col items-center gap-0.5 cursor-pointer active:scale-95"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>إلغاء</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 4. الذيل المالي الرقمي */}
      <div className="bg-[#FAF5ED] px-4 sm:px-6 py-3.5 sm:py-4 border-t border-stone-200/80 space-y-3 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pb-3 border-b border-stone-200/70 text-stone-600">
          <div>
            <span className="block text-[10px] font-bold text-stone-400">قيمة الأصناف</span>
            <span className="font-black font-mono text-stone-800">{formatCurrency(fin.subtotal)}</span>
          </div>

          <div>
            <span className="block text-[10px] font-bold text-stone-400">رسوم التوصيل</span>
            <span className={`font-black font-mono ${fin.deliveryFee > 0 ? "text-[#4A0E17]" : "text-emerald-700"}`}>
              {fin.deliveryFee > 0 ? formatCurrency(fin.deliveryFee) : "مجاناً (0.00 ر.س)"}
            </span>
          </div>

          <div>
            <span className="block text-[10px] font-bold text-stone-400">الخصم المطبق</span>
            <span className={`font-black font-mono ${fin.discount > 0 ? "text-emerald-700" : "text-stone-400"}`}>
              {fin.discount > 0 ? `- ${formatCurrency(fin.discount)}` : "لا يوجد"}
            </span>
          </div>

          <div>
            <span className="block text-[10px] font-bold text-stone-400">طريقة الدفع</span>
            <strong className="text-stone-800 font-black block truncate">{ord.payment_method || "تحويل بنكي"}</strong>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="font-black text-stone-700 block">المبلغ الصافي المطلوب تحصيله</span>
            <span className="text-[10px] font-mono font-bold text-stone-400">www.bademsa.com • طلب رقمي موثّق</span>
          </div>
          <div className="bg-gradient-to-l from-[#C59B27]/15 via-[#E5C058]/25 to-[#C59B27]/15 border border-[#C59B27]/50 px-3.5 py-1.5 rounded-2xl shrink-0">
            <span className="text-base sm:text-xl font-black text-[#4A0E17] font-mono">
              {formatCurrency(fin.finalTotal)}
            </span>
          </div>
        </div>
      </div>
    </article>
  );
};