"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  PackagePlus,
  Save,
  Layers,
  DollarSign,
  Loader2,
  Eye,
  EyeOff,
  Check,
  CheckCheck,
  XCircle,
  Tag,
  Power,
  Box,
} from "lucide-react";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface BoxTier {
  id: string;
  name_ar: string;
  name_en: string;
  subtitle_ar?: string;
  subtitle_en?: string;
  capacity: number;
  price: number;
  is_active?: boolean;
}

interface BoxSettings {
  pricing_mode: "dynamic" | "fixed";
  packaging_fee: number;
  is_enabled: boolean;
  allowed_categories: string[];
}

const defaultTiers: BoxTier[] = [
  {
    id: "box_250g",
    name_ar: "بوكس ربع كيلو (250g)",
    name_en: "Box (250g)",
    subtitle_ar: "8 - 10 قطع",
    capacity: 2,
    price: 25,
    is_active: true,
  },
  {
    id: "box_500g",
    name_ar: "بوكس نصف كيلو (500g)",
    name_en: "Box (500g)",
    subtitle_ar: "16 - 20 قطعة",
    capacity: 4,
    price: 45,
    is_active: true,
  },
  {
    id: "box_1000g",
    name_ar: "بوكس 1 كيلو (1000g)",
    name_en: "Box (1kg)",
    subtitle_ar: "30 - 36 قطعة",
    capacity: 8,
    price: 85,
    is_active: true,
  },
];

export const BoxBuilderSettings: React.FC = () => {
  const { showToast } = useAdminFeedback();
  const [tiers, setTiers] = useState<BoxTier[]>(defaultTiers);
  const [settings, setSettings] = useState<BoxSettings>({
    pricing_mode: "dynamic",
    packaging_fee: 0,
    is_enabled: true,
    allowed_categories: [],
  });
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/box-settings", { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load box settings");
      const data = await res.json();
      const sData = data.settings;
      const tData = data.tiers;
      const cData = data.categories;

      if (sData) {
        setSettings({
          pricing_mode: sData.pricing_mode || "dynamic",
          packaging_fee: Number(sData.packaging_fee) || 0,
          is_enabled: sData.is_enabled ?? true,
          allowed_categories: Array.isArray(sData.allowed_categories) ? sData.allowed_categories : [],
        });
      }

      if (tData && tData.length > 0) {
        setTiers(tData);
      } else {
        setTiers(defaultTiers);
      }

      const uniqueCats = new Set<string>();
      if (cData && Array.isArray(cData) && cData.length > 0) {
        cData.forEach((c: { name_ar?: string; title_ar?: string; name?: string; title?: string }) => {
          const catName = c.name_ar || c.title_ar || c.name || c.title;
          if (catName && typeof catName === "string" && catName.trim()) {
            uniqueCats.add(catName.trim());
          }
        });
      }

      setAllCategories(Array.from(uniqueCats));
    } catch (e) {
      console.error("Error fetching box settings:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const timer = setTimeout(() => {
      if (isMounted) {
        void fetchSettings();
      }
    }, 0);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [fetchSettings]);

  const toggleCategory = (catName: string) => {
    setSettings((prev) => {
      const exists = prev.allowed_categories.includes(catName);
      return {
        ...prev,
        allowed_categories: exists
          ? prev.allowed_categories.filter((c) => c !== catName)
          : [...prev.allowed_categories, catName],
      };
    });
  };

  const handleSelectAllCategories = () => {
    setSettings((prev) => ({
      ...prev,
      allowed_categories: [...allCategories],
    }));
  };

  const handleClearAllCategories = () => {
    setSettings((prev) => ({
      ...prev,
      allowed_categories: [],
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/box-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings, tiers }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر الحفظ");

      showToast("تم حفظ إعدادات البوكسات والأقسام المعتمدة بنجاح! 📦", "success");
      await fetchSettings();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطأ غير متوقع";
      showToast("تعذر الحفظ: " + msg, "error");
    } finally {
      setSaving(false);
    }
  };

  const updateTier = (id: string, field: keyof BoxTier, val: string | number | boolean) => {
    setTiers((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: val } : t))
    );
  };

  if (loading) {
    return (
      <div className="p-10 text-center bg-white rounded-2xl border border-stone-200/80 shadow-2xs">
        <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#4A0E17]" />
        <span className="text-xs text-stone-500 mt-2 block font-bold">
          جاري تحميل إعدادات البوكسات...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-5 select-none">
      {/* 📦 1. بطاقة الإعدادات العامة لخدمة البوكسات بترويسة عنابية متدرجة */}
      <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">إعدادات خدمة صانع البوكسات المخصصة</h3>
              <p className="text-[10.5px] text-[#E5C058]/90 font-bold">
                التحكم في التفعيل، طريقة التسعير، رسوم التغليف، والأقسام المعتمدة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettings((prev) => ({ ...prev, is_enabled: !prev.is_enabled }))}
              className={`px-3.5 py-2 rounded-xl text-xs font-black border flex items-center gap-1.5 cursor-pointer transition ${
                settings.is_enabled
                  ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30"
                  : "bg-rose-500/20 text-rose-200 border-rose-400/40 hover:bg-rose-500/30"
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{settings.is_enabled ? "الخدمة مفعّلة" : "الخدمة متوقفة"}</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 bg-[#E5C058] hover:bg-[#d8b146] text-[#32060B] rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer transition active:scale-95 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? "جاري الحفظ..." : "حفظ التغييرات"}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* التسعير ورسوم التغليف */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#FAF5ED]/80 p-4 rounded-2xl border border-stone-200/80 space-y-2.5">
              <label className="text-xs font-black text-[#4A0E17] block">نظام تسعير البوكس:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, pricing_mode: "dynamic" })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition border cursor-pointer ${
                    settings.pricing_mode === "dynamic"
                      ? "bg-[#4A0E17] text-[#E5C058] border-[#4A0E17] shadow-xs"
                      : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  ديناميكي (مجموع الحبات)
                </button>
                <button
                  type="button"
                  onClick={() => setSettings({ ...settings, pricing_mode: "fixed" })}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition border cursor-pointer ${
                    settings.pricing_mode === "fixed"
                      ? "bg-[#4A0E17] text-[#E5C058] border-[#4A0E17] shadow-xs"
                      : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  ثابت (سعر محدد للبوكس)
                </button>
              </div>
            </div>

            <div className="bg-[#FAF5ED]/80 p-4 rounded-2xl border border-stone-200/80 space-y-2.5">
              <label className="text-xs font-black text-[#4A0E17] flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-[#C59B27]" />
                <span>رسوم التغليف الإضافية (ر.س):</span>
              </label>
              <NumericInput
                allowDecimal
                suffix="ر.س"
                min={0}
                value={settings.packaging_fee}
                onChange={(val) => {
                  const parsed = val === "" ? 0 : Number(val);
                  setSettings({ ...settings, packaging_fee: Number.isFinite(parsed) ? parsed : 0 });
                }}
                className="bg-white"
                placeholder="0.00"
                ariaLabel="رسوم التغليف الإضافية"
              />
            </div>
          </div>

          {/* اختيار الأقسام المعتمدة */}
          <div className="bg-[#FAF5ED]/70 p-4 sm:p-5 rounded-2xl border border-[#C59B27]/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-200/60 pb-2.5">
              <div>
                <h4 className="text-xs font-black text-[#4A0E17] flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-[#C59B27]" />
                  <span>الأقسام المعتمدة التي تظهر في صانع البوكسات:</span>
                </h4>
                <p className="text-[10.5px] text-stone-500 font-medium mt-0.5">
                  اختر الأقسام التي ترغب بعرض منتجاتها للعميل عند تشكيل البوكس.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSelectAllCategories}
                  className="text-[11px] font-bold text-stone-700 hover:text-stone-900 bg-white border border-stone-200 px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer active:scale-95"
                >
                  <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>تحديد الكل</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAllCategories}
                  className="text-[11px] font-bold text-stone-700 hover:text-rose-600 bg-white border border-stone-200 px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer active:scale-95"
                >
                  <XCircle className="w-3.5 h-3.5 text-rose-500" />
                  <span>إلغاء الكل</span>
                </button>
              </div>
            </div>

            {allCategories.length === 0 ? (
              <div className="p-4 text-center text-xs text-stone-400 bg-white rounded-xl border border-stone-200">
                لم يتم العثور على أقسام مسجلة في المنتجات حالياً.
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 pt-1">
                {allCategories.map((cat) => {
                  const isSelected = settings.allowed_categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={`px-3 py-1.5 rounded-full text-xs font-black border transition-all flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? "bg-[#4A0E17] text-white border-[#4A0E17] shadow-xs"
                          : "bg-white text-stone-700 border-stone-200 hover:border-[#4A0E17]/40 hover:bg-[#FAF5ED]"
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full flex items-center justify-center border transition ${
                          isSelected
                            ? "bg-[#E5C058] text-[#4A0E17] border-[#E5C058]"
                            : "border-stone-300 bg-stone-50"
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="text-[10.5px] text-stone-500 font-bold pt-1">
              {settings.allowed_categories.length === 0
                ? "ملاحظة: عند عدم تحديد أي قسم، ستظهر جميع أصناف المتجر المتوفرة تلقائياً."
                : `تم تفعيل (${settings.allowed_categories.length}) من أصل (${allCategories.length}) قسم.`}
            </div>
          </div>
        </div>
      </div>

      {/* 📐 2. بطاقات أحجام البوكس الهندسية */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-black text-[#4A0E17] flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#C59B27]" />
            <span>أحجام ومقاسات البوكسات ({tiers.length}):</span>
          </span>
          <span className="text-[10.5px] font-bold text-stone-500">
            لا تنسَ الضغط على «حفظ التغييرات» بالأعلى بعد التعديل
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tiers.map((tier) => {
            const isTierActive = tier.is_active ?? true;
            return (
              <article
                key={tier.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col transition ${
                  isTierActive
                    ? "border-stone-200/90 hover:border-[#C59B27]/60"
                    : "border-stone-200 opacity-80"
                }`}
              >
                {/* ترويسة المقاس */}
                <div
                  className={`px-4 py-3 border-b flex items-center justify-between gap-2 ${
                    isTierActive
                      ? "bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white border-[#C59B27]/40"
                      : "bg-stone-100 text-stone-600 border-stone-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Box
                      className={`w-4 h-4 shrink-0 ${
                        isTierActive ? "text-[#E5C058]" : "text-stone-400"
                      }`}
                    />
                    <span className="text-xs font-black truncate">{tier.name_ar || tier.id}</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-lg shrink-0 ${
                      isTierActive
                        ? "bg-black/25 text-[#E5C058] border border-[#E5C058]/30"
                        : "bg-white text-stone-500 border border-stone-300"
                    }`}
                  >
                    {tier.id}
                  </span>
                </div>

                {/* الخلايا الرقمية الدافئة + حقول التعديل */}
                <div className="p-4 flex-1 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-[#FAF5ED]/80 rounded-xl p-2.5 border border-stone-200/70 text-center">
                      <span className="block text-[10px] font-bold text-stone-500">السعة المعتمدة</span>
                      <span className="text-base font-black text-stone-900 font-mono tabular-nums">
                        {tier.capacity}{" "}
                        <span className="text-[10px] font-sans font-bold text-stone-500">قطع</span>
                      </span>
                    </div>
                    <div className="bg-[#FAF5ED]/80 rounded-xl p-2.5 border border-stone-200/70 text-center">
                      <span className="block text-[10px] font-bold text-stone-500">السعر الثابت</span>
                      <span className="text-base font-black text-[#4A0E17] font-mono tabular-nums">
                        {Number(tier.price || 0).toFixed(0)}{" "}
                        <span className="text-[10px] font-sans font-bold text-stone-500">ر.س</span>
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      الاسم بالعربي:
                    </label>
                    <input
                      type="text"
                      value={tier.name_ar}
                      onChange={(e) => updateTier(tier.id, "name_ar", e.target.value)}
                      className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      الاسم بالإنجليزي:
                    </label>
                    <input
                      type="text"
                      value={tier.name_en}
                      onChange={(e) => updateTier(tier.id, "name_en", e.target.value)}
                      className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-stone-700 mb-1">
                      ملاحظة / عدد القطع (تظهر تحت البوكس):
                    </label>
                    <input
                      type="text"
                      placeholder="مثال: 8 - 10 قطع"
                      value={tier.subtitle_ar || ""}
                      onChange={(e) => updateTier(tier.id, "subtitle_ar", e.target.value)}
                      className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        السعة (قطع):
                      </label>
                      <NumericInput
                        allowDecimal={false}
                        min={1}
                        showSteppers
                        value={tier.capacity}
                        onChange={(val) => {
                          const parsed = val === "" ? 0 : Number(val);
                          updateTier(tier.id, "capacity", Number.isFinite(parsed) ? parsed : 0);
                        }}
                        className="bg-white"
                        ariaLabel="سعة البوكس بالقطع"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-stone-700 mb-1">
                        السعر الثابت (ر.س):
                      </label>
                      <NumericInput
                        allowDecimal
                        suffix="ر.س"
                        min={0}
                        value={tier.price}
                        onChange={(val) => {
                          const parsed = val === "" ? 0 : Number(val);
                          updateTier(tier.id, "price", Number.isFinite(parsed) ? parsed : 0);
                        }}
                        className="bg-white"
                        ariaLabel="السعر الثابت للبوكس"
                      />
                    </div>
                  </div>
                </div>

                {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70">
                  <button
                    type="button"
                    onClick={() => updateTier(tier.id, "is_active", !isTierActive)}
                    className={`w-full h-9 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition border active:scale-95 ${
                      isTierActive
                        ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-white hover:bg-stone-100 text-stone-600 border-stone-300"
                    }`}
                  >
                    {isTierActive ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>مفعّل في المتجر (انقر للإيقاف)</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-stone-500" />
                        <span>معطّل حالياً (انقر للتفعيل)</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
