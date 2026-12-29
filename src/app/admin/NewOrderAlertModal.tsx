"use client";

import React from "react";
import {
  BellRing,
  CheckCircle2,
  Gift,
  Loader2,
  MapPin,
  Phone,
  Store,
  Truck,
  User,
  Volume2,
  AlertTriangle,
  X,
  CheckCheck,
} from "lucide-react";
import type { AdminOrder } from "./OrdersManager";
import { calculateOrderFinancials, formatCurrency } from "@/lib/orderPricing";

interface NewOrderAlertModalProps {
  orders: AdminOrder[];
  isAccepting: boolean;
  isAcceptingAll?: boolean;
  acceptError: string | null;
  isAudioUnlocked: boolean;
  onUnlockAudio: () => void;
  onAccept: (orderId: string) => Promise<void>;
  onAcceptAll?: () => Promise<void>;
  onDismiss?: () => void;
}

export const NewOrderAlertModal: React.FC<NewOrderAlertModalProps> = ({
  orders,
  isAccepting,
  isAcceptingAll = false,
  acceptError,
  isAudioUnlocked,
  onUnlockAudio,
  onAccept,
  onAcceptAll,
  onDismiss,
}) => {
  if (!orders || orders.length === 0) return null;

  const pendingCount = orders.length;
  const isBusy = isAccepting || isAcceptingAll;

  const currentOrder = orders[0];
  const fin = calculateOrderFinancials(currentOrder);
  const createdTime = currentOrder.created_at
    ? new Date(currentOrder.created_at).toLocaleTimeString("ar-SA", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="new-order-alert-title"
    >
      <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border-2 border-[#C59B27] overflow-hidden text-[#2D2321] max-h-[92vh] flex flex-col">
        {/* الرأس الملكي مع شعار بادم ونبض التنبيه */}
        <div className="bg-[#4A0E17] text-white px-5 sm:px-6 py-4 sm:py-5 border-b border-[#C59B27]/40 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <span className="absolute -inset-1 rounded-2xl bg-[#E5C058]/40 animate-ping" />
              <div className="relative w-12 h-12 rounded-2xl bg-[#32060B] border-2 border-[#E5C058] overflow-hidden flex items-center justify-center shadow-lg">
                <img
                  src="/icon-192.png"
                  alt="BADEM"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 bg-[#E5C058] text-[#32060B] text-[10px] font-black px-2.5 py-0.5 rounded-full">
                  <BellRing className="w-3 h-3 animate-bounce" />
                  <span>طلب جديد!</span>
                </span>
                {pendingCount > 1 && (
                  <span className="text-[11px] font-black bg-[#E5C058]/20 text-[#E5C058] border border-[#E5C058]/40 px-2.5 py-0.5 rounded-full tabular-nums">
                    طلب 1 من {pendingCount} بانتظار القبول
                  </span>
                )}
              </div>
              <h2
                id="new-order-alert-title"
                dir="ltr"
                className="text-sm sm:text-base font-black text-white mt-1.5 font-mono whitespace-nowrap inline-block"
              >
                #{currentOrder.id}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {createdTime && (
              <span className="text-xs font-bold text-[#E5C058] bg-white/10 px-2.5 py-1 rounded-xl whitespace-nowrap">
                {createdTime}
              </span>
            )}
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                aria-label="إغلاق نافذة التنبيه مؤقتاً"
                title="إغلاق مؤقت وإيقاف الصوت"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* تنبيه فك حظر الصوت إن لم يكن مفعّلاً بعد */}
        {!isAudioUnlocked && (
          <button
            type="button"
            onClick={onUnlockAudio}
            className="w-full bg-amber-100 hover:bg-amber-200 text-amber-950 px-4 py-2.5 text-xs font-black flex items-center justify-center gap-2 border-b border-amber-300 cursor-pointer transition"
          >
            <Volume2 className="w-4 h-4 text-amber-800 animate-pulse" />
            <span>المتصفح كتم الصوت مؤقتاً — اضغط هنا لتشغيل جرس الطلبات</span>
          </button>
        )}

        {/* محتوى تفاصيل الطلب */}
        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto overscroll-contain">
          {/* شارات نوع الاستلام والإهداء */}
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-black px-3 py-1 rounded-full border ${
                fin.isPickup
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-blue-50 text-blue-800 border-blue-200"
              }`}
            >
              {fin.isPickup ? <Store className="w-3.5 h-3.5" /> : <Truck className="w-3.5 h-3.5" />}
              <span>{fin.isPickup ? "استلام من الفرع" : "توصيل للمنزل"}</span>
            </span>

            <span className="text-xs font-bold px-3 py-1 rounded-full bg-[#FAF5ED] text-[#4A0E17] border border-stone-200">
              {currentOrder.payment_method || "تحويل بنكي"}
            </span>

            {currentOrder.is_gift && (
              <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 text-xs font-black px-3 py-1 rounded-full border border-amber-300">
                <Gift className="w-3.5 h-3.5 text-amber-700" />
                <span>طلب إهداء</span>
              </span>
            )}
          </div>

          {/* بيانات العميل والعنوان */}
          <div className="bg-[#FAF5ED] p-4 rounded-2xl border border-stone-200/80 space-y-2 text-xs">
            <div className="flex items-center gap-2 font-black text-stone-800">
              <User className="w-4 h-4 text-[#C59B27] shrink-0" />
              <span>{currentOrder.customer_name || "عميل بادم"}</span>
            </div>
            {currentOrder.customer_phone && (
              <div className="flex items-center gap-2 font-bold text-stone-600">
                <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
                <span dir="ltr" className="font-mono">
                  {currentOrder.customer_phone}
                </span>
              </div>
            )}
            <div className="flex items-start gap-2 font-bold text-stone-700">
              <MapPin className="w-4 h-4 text-[#4A0E17] shrink-0 mt-0.5" />
              <span>
                {currentOrder.city || "الرياض"}
                {currentOrder.district ? `، ${currentOrder.district}` : ""}
                {currentOrder.street ? ` - ${currentOrder.street}` : ""}
              </span>
            </div>
          </div>

          {/* الأصناف المطلوبة */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-black text-stone-400 block">
              الأصناف المطلوبة ({Array.isArray(currentOrder.items) ? currentOrder.items.length : 0}):
            </span>
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-2xl overflow-hidden bg-white max-h-44 overflow-y-auto">
              {Array.isArray(currentOrder.items) &&
                currentOrder.items.map((item, idx) => (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-lg bg-[#4A0E17] text-[#E5C058] font-black flex items-center justify-center text-[11px] font-mono shrink-0">
                        {item.quantity}
                      </span>
                      <div className="min-w-0">
                        <span className="font-bold text-stone-800 block truncate">
                          {item.title || "صنف"}
                        </span>
                        {(item.portion || item.portionNote) && (
                          <span className="text-[10px] text-stone-400 block truncate">
                            {item.portion || item.portionNote}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-black text-[#4A0E17] font-mono shrink-0">
                      {(Number(item.price || 0) * item.quantity).toFixed(2)} ر.س
                    </span>
                  </div>
                ))}
            </div>
          </div>

          {/* الإجمالي الصافي */}
          <div className="bg-[#FAF5ED] px-4 py-3 rounded-2xl border border-[#C59B27]/40 flex items-center justify-between">
            <span className="text-xs font-black text-stone-700">الإجمالي المطلوب:</span>
            <span className="text-xl font-black text-[#4A0E17] font-mono">
              {formatCurrency(fin.finalTotal)}
            </span>
          </div>

          {/* رسالة خطأ واضحة في حال فشل الاتصال بالسيرفر */}
          {acceptError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{acceptError}</span>
            </div>
          )}
        </div>

        {/* أزرار القبول لإيقاف الصوت وبدء التجهيز */}
        <div className="p-5 bg-[#FAF5ED] border-t border-stone-200 space-y-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void onAccept(currentOrder.id)}
            className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isAccepting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>جاري قبول الطلب...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>موافق — قبول الطلب وإيقاف الصوت</span>
              </>
            )}
          </button>

          {pendingCount > 1 && onAcceptAll && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void onAcceptAll()}
              className="w-full py-2.5 px-5 rounded-2xl bg-[#4A0E17] hover:bg-[#32060B] text-[#E5C058] border border-[#C59B27]/50 font-black text-xs shadow-sm flex items-center justify-center gap-2 cursor-pointer transition active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed tabular-nums"
            >
              {isAcceptingAll ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري قبول جميع الطلبات...</span>
                </>
              ) : (
                <>
                  <CheckCheck className="w-4 h-4" />
                  <span>قبول الكل ({pendingCount}) وإيقاف الصوت</span>
                </>
              )}
            </button>
          )}

          <p className="text-[10px] text-center text-stone-500 font-bold">
            سيتم تأكيد استلام الطلب وإيقاف جرس التنبيه تلقائياً
          </p>
        </div>
      </div>
    </div>
  );
};