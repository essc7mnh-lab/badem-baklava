"use client";

import React, { useState } from "react";
import Image from "next/image";
import { X, ShoppingBag, Plus, Minus, ArrowLeft, ArrowRight, Tag, Trash2, Loader2 } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useLanguage } from "@/context/LanguageContext";

interface CartDrawerProps {
  onCheckout?: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onCheckout }) => {
  const {
    cart,
    isCartOpen,
    setIsCartOpen,
    updateQuantity,
    subtotal,
    discountAmount,
    discountPercent,
    couponCode,
    applyCoupon,
    removeCoupon,
    couponMessage,
  } = useCart();
  const { dir, t } = useLanguage();
  const [couponInput, setCouponInput] = useState("");
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  // حساب المجموع الصافي للمنتجات فقط بعد الخصم (بدون أي رسوم توصيل)
  const itemsTotal = Math.max(0, subtotal - discountAmount);

  if (!isCartOpen) return null;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCoupon = couponInput.trim();
    if (!cleanCoupon || isApplyingCoupon) return;
    setIsApplyingCoupon(true);
    try {
      await applyCoupon(cleanCoupon);
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    removeCoupon();
    setCouponInput("");
  };

  const handleProceedCheckout = () => {
    if (cart.length === 0) return;
    setIsCartOpen(false);
    if (onCheckout) onCheckout();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end animate-in fade-in duration-200">
      {/* خلفية الإغلاق الشفافة */}
      <div 
        className="absolute inset-0 cursor-pointer" 
        onClick={() => setIsCartOpen(false)} 
        aria-label="Close cart overlay"
      />

      {/* لوحة السلة الجانبية */}
      <div className="relative w-full max-w-md bg-[#FAF5ED] h-full shadow-2xl flex flex-col border-s border-stone-200 z-10 animate-in slide-in-from-right duration-300">
        
        {/* الترويسة الفاخرة */}
        <div className="p-4 bg-[#4A0E17] text-white border-b border-[#C59B27]/30 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center text-[#E5C058]">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">{t("cartTitle")}</h3>
              <span className="text-[10px] text-stone-300">
                {cart.length} {t("items") || "أصناف مختارة"}
              </span>
            </div>
          </div>
          <button
            onClick={() => setIsCartOpen(false)}
            className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition cursor-pointer"
            aria-label="Close cart"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* قائمة منتجات السلة */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 no-scrollbar overscroll-contain">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-stone-400 space-y-3 py-16">
              <div className="w-20 h-20 rounded-3xl bg-[#4A0E17]/5 flex items-center justify-center text-[#4A0E17]/40">
                <ShoppingBag className="w-10 h-10 stroke-[1.5]" />
              </div>
              <div className="text-center">
                <p className="text-sm font-bold text-stone-700">{t("emptyCart")}</p>
                <p className="text-xs text-stone-400 mt-0.5">أضف أصنافك الفاخرة المفضلة لتظهر هنا</p>
              </div>
            </div>
          ) : (
            cart.map((item, idx) => (
              <div
                key={`${item.id}-${item.portionNote || idx}`}
                className="bg-white p-3 rounded-2xl border border-stone-200/90 flex items-center justify-between gap-3 shadow-2xs hover:border-[#4A0E17]/20 transition"
              >
                {/* صورة الصنف */}
                <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-stone-100 shrink-0 bg-stone-50">
                  <Image
                    src={item.image || "/placeholder-baklava.svg"}
                    alt={item.title || "منتج"}
                    fill
                    sizes="56px"
                    quality={75}
                    className="object-cover"
                  />
                </div>

                {/* التفاصيل والأسعار */}
                <div className="flex-1 min-w-0">
                  <h5 className="text-xs font-bold text-stone-900 truncate leading-snug">
                    {item.title}
                  </h5>
                  {item.portionNote && (
                    <span className="text-[10px] text-stone-400 block truncate mt-0.5">
                      {item.portionNote}
                    </span>
                  )}
                  <div className="text-xs font-black text-[#4A0E17] mt-1">
                    {(Number(item.price) * item.quantity).toFixed(2)} {t("currency")}
                  </div>
                </div>

                {/* أزرار زيادة ونقص الكمية */}
                <div className="flex items-center gap-1.5 bg-[#FAF5ED] p-1 rounded-xl border border-stone-200/70 shrink-0">
                  <button
                    onClick={() => updateQuantity(idx, -1)}
                    className="w-6 h-6 bg-white hover:bg-rose-50 hover:text-rose-600 rounded-lg flex items-center justify-center font-bold text-xs shadow-2xs transition active:scale-90 cursor-pointer"
                    title={item.quantity === 1 ? "حذف" : "تقليل"}
                  >
                    {item.quantity === 1 ? <Trash2 className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                  </button>
                  
                  <span className="text-xs font-mono font-black w-5 text-center text-stone-800">
                    {item.quantity}
                  </span>

                  <button
                    onClick={() => updateQuantity(idx, 1)}
                    className="w-6 h-6 bg-white hover:bg-emerald-50 hover:text-emerald-700 rounded-lg flex items-center justify-center font-bold text-xs shadow-2xs transition active:scale-90 cursor-pointer"
                    title="زيادة"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* ملخص الحسابات، الكوبون، وزر إتمام الطلب */}
        <div className="p-4 bg-white border-t border-stone-200 space-y-3.5 shadow-lg">
          
          {/* حقل إدخال الكوبون */}
          <form onSubmit={handleApplyCoupon} className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 right-3 rtl:right-3 ltr:left-3 text-stone-400 pointer-events-none" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder={t("couponPlaceholder")}
                className="w-full bg-[#FAF5ED] border border-stone-200 rounded-xl px-3 py-2 text-xs uppercase font-mono font-bold focus:outline-hidden focus:border-[#4A0E17] rtl:pr-8 ltr:pl-8 placeholder:text-stone-400"
              />
            </div>
            <button
              type="submit"
              disabled={!couponInput.trim() || isApplyingCoupon}
              className="bg-[#4A0E17] hover:bg-[#36070E] disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 flex items-center justify-center gap-1.5 min-w-16"
            >
              {isApplyingCoupon ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t("apply")}
            </button>
          </form>

          {/* شارة الكوبون المطبّق حالياً مع زر الإزالة */}
          {couponCode && (
            <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span className="font-mono font-black text-emerald-900 truncate">{couponCode}</span>
                {discountPercent > 0 && (
                  <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-full shrink-0">
                    -{discountPercent}%
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleRemoveCoupon}
                title="إزالة الكوبون"
                aria-label="إزالة الكوبون"
                className="text-rose-600 hover:text-rose-800 hover:bg-rose-100 rounded-lg p-1 transition cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* رسائل تأكيد أو خطأ الكوبون */}
          {couponMessage && (
            <p
              className={`text-[11px] font-bold px-1 ${
                couponMessage.isError ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              {couponMessage.text}
            </p>
          )}

          {/* تفاصيل الفاتورة النظيفة (بدون رسوم توصيل) */}
          <div className="space-y-1.5 text-xs text-stone-600 pt-2 border-t border-stone-100">
            <div className="flex justify-between">
              <span>{t("subtotal")}:</span>
              <span className="font-bold text-stone-800">{subtotal.toFixed(2)} {t("currency")}</span>
            </div>

            {discountPercent > 0 && (
              <div className="flex justify-between text-emerald-700 font-bold">
                <span>{t("discount")} ({discountPercent}%):</span>
                <span>- {discountAmount.toFixed(2)} {t("currency")}</span>
              </div>
            )}

            <div className="flex justify-between text-sm font-black text-[#4A0E17] pt-2 border-t border-stone-200">
              <span>{t("total")}:</span>
              <span>{itemsTotal.toFixed(2)} {t("currency")}</span>
            </div>

            {/* تنبيه يوضح للعميل أن التوصيل يحدد في الخطوة التالية */}
            <p className="text-[10px] text-stone-400 text-center pt-1">
              * يتم تحديد خيار (التوصيل أو الاستلام من الفرع) في الخطوة التالية.
            </p>
          </div>

          {/* زر المتابعة للدفع */}
          <button
            onClick={handleProceedCheckout}
            disabled={cart.length === 0}
            className="w-full bg-[#4A0E17] hover:bg-[#36070E] disabled:bg-stone-200 disabled:text-stone-400 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-2xl flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all transform active:scale-98 cursor-pointer"
          >
            <span>{t("checkout")}</span>
            {dir === "rtl" ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>
        </div>

      </div>
    </div>
  );
};