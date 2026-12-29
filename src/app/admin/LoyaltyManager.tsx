"use client";

import React, { useState } from "react";
import { Plus, Trash2, Edit3, Coins, Medal, Loader2, Check, Star } from "lucide-react";
import { translateToGourmetEnglish } from "@/lib/gourmetTranslator";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface LoyaltyRewardItem {
  id: string;
  title_ar: string;
  title_en: string;
  discount_percent: number;
  points_required: number;
}

interface LoyaltyManagerProps {
  loyaltyRewards: LoyaltyRewardItem[];
  pointsPerSar: number;
  setPointsPerSar: React.Dispatch<React.SetStateAction<number>>;
  fetchData: () => Promise<void>;
}

export const LoyaltyManager: React.FC<LoyaltyManagerProps> = ({
  loyaltyRewards,
  pointsPerSar,
  setPointsPerSar,
  fetchData,
}) => {
  const { showToast, confirmAction } = useAdminFeedback();
  const [editingRewardId, setEditingRewardId] = useState<string | null>(null);
  const [newLoyaltyReward, setNewLoyaltyReward] = useState({
    title_ar: "",
    title_en: "",
    discount_percent: "",
    points_required: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSavePointsRate = async () => {
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/admin/loyalty", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ points_per_sar: Number(pointsPerSar) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطأ أثناء الحفظ");
      showToast("تم تحديث معدل احتساب النقاط بنجاح! 🪙", "success");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ الإعدادات: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveLoyaltyReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLoyaltyReward.title_ar || !newLoyaltyReward.discount_percent || !newLoyaltyReward.points_required) {
      showToast("يرجى إكمال بيانات المكافأة", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title_ar: newLoyaltyReward.title_ar.trim(),
        title_en: newLoyaltyReward.title_en.trim() || translateToGourmetEnglish(newLoyaltyReward.title_ar),
        discount_percent: parseInt(newLoyaltyReward.discount_percent),
        points_required: parseInt(newLoyaltyReward.points_required),
      };

      if (editingRewardId) {
        const res = await fetch("/api/admin/loyalty", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingRewardId, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");
        showToast("تم تحديث المكافأة بنجاح! ✏️", "success");
      } else {
        const res = await fetch("/api/admin/loyalty", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء الحفظ");
        showToast("تمت إضافة المكافأة بنجاح!", "success");
      }

      setEditingRewardId(null);
      setNewLoyaltyReward({ title_ar: "", title_en: "", discount_percent: "", points_required: "" });
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ المكافأة: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteReward = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف المكافأة نهائياً",
      message: "هل أنت متأكد من حذف هذه المكافأة نهائياً؟",
      confirmText: "حذف المكافأة",
      variant: "danger",
    });
    if (confirmed) {
      try {
        const res = await fetch(`/api/admin/loyalty?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء الحذف");
        await fetchData();
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "خطأ أثناء الحذف";
        showToast("تعذر الحذف: " + message, "error");
      }
    }
  };

  return (
    <div className="space-y-5 select-none">
      {/* 🪙 1. بطاقة إعدادات معدل النقاط بترويسة عنابية هندسية */}
      <div className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden">
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
              <Coins className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">معدل احتساب نقاط المشتريات التلقائي</h3>
              <p className="text-[10.5px] text-[#E5C058]/90 font-bold">
                عدد النقاط المكتسبة تلقائياً لكل 1 ريال سعودي في الطلبات المكتملة
              </p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-black/25 border border-[#E5C058]/35 text-xs font-mono font-black text-[#E5C058] tabular-nums">
            1 ر.س = {pointsPerSar} نقطة
          </span>
        </div>

        <div className="p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 max-w-lg">
          <div className="w-full sm:flex-1">
            <NumericInput
              allowDecimal
              min={0}
              suffix="نقطة"
              value={pointsPerSar}
              onChange={(val) => {
                const parsed = val === "" ? 0 : Number(val);
                setPointsPerSar(Number.isFinite(parsed) ? parsed : 0);
              }}
              ariaLabel="معدل النقاط لكل ريال"
            />
          </div>

          <button
            type="button"
            onClick={handleSavePointsRate}
            disabled={isSubmitting}
            className="w-full sm:w-auto px-6 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-black shadow-xs transition active:scale-95 cursor-pointer shrink-0 flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Check className="w-3.5 h-3.5 text-[#E5C058]" />
            )}
            <span>{isSubmitting ? "جاري الحفظ..." : "حفظ المعدل"}</span>
          </button>
        </div>
      </div>

      {/* 📝 2. نموذج إضافة وتعديل مكافأة النقاط بترويسة عنابية متدرجة */}
      <form
        onSubmit={handleSaveLoyaltyReward}
        className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden"
      >
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
              {editingRewardId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {editingRewardId ? "تعديل مكافأة النقاط" : "إضافة مكافأة استبدال نقاط جديدة"}
              </h3>
              <p className="text-[10.5px] text-[#E5C058]/90 font-bold">
                مستويات الاستبدال التي تظهر للعملاء في نادي مكافآت بادَم
              </p>
            </div>
          </div>

          {editingRewardId && (
            <button
              type="button"
              onClick={() => {
                setEditingRewardId(null);
                setNewLoyaltyReward({ title_ar: "", title_en: "", discount_percent: "", points_required: "" });
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white font-bold cursor-pointer transition"
            >
              إلغاء التعديل ✕
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-bold text-stone-700 mb-1">اسم المكافأة بالعربي *:</label>
              <input
                type="text"
                required
                placeholder="مثال: خصم 15% للملوك"
                value={newLoyaltyReward.title_ar}
                onChange={(e) => {
                  setNewLoyaltyReward({
                    ...newLoyaltyReward,
                    title_ar: e.target.value,
                    title_en: translateToGourmetEnglish(e.target.value),
                  });
                }}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-bold focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">الاسم بالإنجليزي (ترجمة فورية):</label>
              <input
                type="text"
                placeholder="15% Royal Discount"
                value={newLoyaltyReward.title_en}
                onChange={(e) => setNewLoyaltyReward({ ...newLoyaltyReward, title_en: e.target.value })}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">نسبة الخصم الممنوحة (%) *:</label>
              <NumericInput
                allowDecimal={false}
                min={1}
                max={100}
                suffix="%"
                showSteppers
                required
                placeholder="15"
                value={newLoyaltyReward.discount_percent}
                onChange={(val) => setNewLoyaltyReward({ ...newLoyaltyReward, discount_percent: val })}
                ariaLabel="نسبة الخصم الممنوحة"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">عدد النقاط المطلوبة للاستبدال *:</label>
              <NumericInput
                allowDecimal={false}
                min={1}
                suffix="نقطة"
                required
                placeholder="150"
                value={newLoyaltyReward.points_required}
                onChange={(val) => setNewLoyaltyReward({ ...newLoyaltyReward, points_required: val })}
                ariaLabel="عدد النقاط المطلوبة للاستبدال"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-6 py-2.5 text-white rounded-xl text-xs font-black shadow cursor-pointer flex items-center gap-2 transition disabled:opacity-50 ${
                editingRewardId
                  ? "bg-amber-700 hover:bg-amber-800"
                  : "bg-[#4A0E17] hover:bg-[#36070E]"
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : editingRewardId ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
              )}
              <span>{editingRewardId ? "حفظ تعديلات المكافأة" : "حفظ المكافأة"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 🏅 3. بطاقات مستويات المكافآت الرقمية */}
      {loyaltyRewards.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Medal className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لا توجد مكافآت ولاء مضافة حالياً.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {loyaltyRewards.map((r) => (
            <article
              key={r.id}
              className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden flex flex-col transition hover:border-[#C59B27]/60 hover:shadow-md"
            >
              {/* ترويسة المستوى */}
              <div className="px-4 py-3 bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white border-b border-[#C59B27]/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
                    <Medal className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono font-bold text-[#E5C058] tracking-wider uppercase truncate">
                    LOYALTY TIER
                  </span>
                </div>
                <span className="px-3 py-1 rounded-xl bg-[#E5C058] text-[#32060B] font-mono font-black text-sm tabular-nums shrink-0">
                  -{r.discount_percent}%
                </span>
              </div>

              {/* محتوى البطاقة */}
              <div className="p-4 flex-1 space-y-3">
                <div>
                  <h4 className="font-black text-sm text-stone-900 truncate">{r.title_ar}</h4>
                  <span className="text-[11px] text-stone-400 font-medium block truncate mt-0.5">
                    {r.title_en}
                  </span>
                </div>

                <div className="bg-[#FAF5ED]/85 px-3.5 py-2.5 rounded-xl border border-[#C59B27]/35 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-stone-600 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-[#E5C058] fill-[#E5C058]" />
                    <span>النقاط المطلوبة:</span>
                  </span>
                  <span className="text-base font-black text-[#4A0E17] font-mono tabular-nums">
                    {r.points_required}{" "}
                    <span className="text-[11px] font-sans font-bold text-stone-500">نقطة</span>
                  </span>
                </div>
              </div>

              {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
              <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRewardId(r.id);
                    setNewLoyaltyReward({
                      title_ar: r.title_ar,
                      title_en: r.title_en,
                      discount_percent: String(r.discount_percent),
                      points_required: String(r.points_required),
                    });
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="h-9 bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200 hover:border-amber-300 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>تعديل</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteReward(r.id)}
                  className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
