"use client";

import React, { useState, useMemo } from "react";
import Image from "next/image";
import {
  Plus,
  Trash2,
  Edit3,
  Upload,
  Loader2,
  Check,
  Wand2,
  ImageIcon,
  Link2,
  Sparkles,
} from "lucide-react";
import { translateToGourmetEnglish } from "@/lib/gourmetTranslator";
import type { CategoryItem } from "./CategoriesManager";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface BannerItem {
  id: string;
  title_ar: string;
  title_en: string;
  subtitle_ar?: string | null;
  subtitle_en?: string | null;
  tag_ar?: string | null;
  image_url: string;
  target_category_slug?: string | null;
}

interface BannersManagerProps {
  banners: BannerItem[];
  categories: CategoryItem[];
  fetchData: () => Promise<void>;
}

export const BannersManager: React.FC<BannersManagerProps> = ({
  banners,
  categories,
  fetchData,
}) => {
  const { showToast, confirmAction } = useAdminFeedback();
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [newBanner, setNewBanner] = useState({
    title_ar: "",
    title_en: "",
    subtitle_ar: "",
    subtitle_en: "",
    tag_ar: "عرض حصري",
    image_url: "",
    target_category_slug: "",
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name_ar);
    }
    return map;
  }, [categories]);

  const stats = useMemo(() => {
    const linked = banners.filter((b) => Boolean(b.target_category_slug)).length;
    return {
      total: banners.length,
      linked,
      general: banners.length - linked,
    };
  }, [banners]);

  const handleBannerTitleArChange = (value: string) => {
    const translated = translateToGourmetEnglish(value);
    setNewBanner((prev) => ({
      ...prev,
      title_ar: value,
      title_en: translated,
    }));
  };

  const handleBannerSubtitleArChange = (value: string) => {
    const translated = translateToGourmetEnglish(value);
    setNewBanner((prev) => ({
      ...prev,
      subtitle_ar: value,
      subtitle_en: translated,
    }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      const file = files[0];
      if (file.size > 5 * 1024 * 1024) {
        showToast(`الملف ${file.name} كبير جداً، الحد الأقصى المسموح به هو 5 ميجابايت`, "error");
        return;
      }

      const formData = new FormData();
      formData.append("file", file);
      formData.append("target", "banner");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "فشل رفع الصورة");

      setNewBanner((prev) => ({ ...prev, image_url: data.url }));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ غير متوقع";
      showToast("خطأ أثناء رفع الصورة: " + message, "error");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBanner.image_url) {
      showToast("يرجى رفع صورة الإعلان أولاً", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title_ar: newBanner.title_ar.trim(),
        title_en: newBanner.title_en.trim() || translateToGourmetEnglish(newBanner.title_ar),
        subtitle_ar: newBanner.subtitle_ar.trim(),
        subtitle_en: newBanner.subtitle_en.trim() || translateToGourmetEnglish(newBanner.subtitle_ar),
        tag_ar: newBanner.tag_ar.trim(),
        image_url: newBanner.image_url.trim(),
        target_category_slug: newBanner.target_category_slug || null,
      };

      if (editingBannerId) {
        const res = await fetch("/api/admin/banners", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingBannerId, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");
        showToast("تم تحديث العرض بنجاح! ✏️", "success");
      } else {
        const res = await fetch("/api/admin/banners", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء النشر");
        showToast("تم نشر العرض بنجاح! 🎊", "success");
      }

      setEditingBannerId(null);
      setNewBanner({
        title_ar: "",
        title_en: "",
        subtitle_ar: "",
        subtitle_en: "",
        tag_ar: "عرض حصري",
        image_url: "",
        target_category_slug: "",
      });
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ البانر: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBanner = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف العرض الترويجي",
      message: "هل أنت متأكد من حذف هذا العرض؟",
      confirmText: "حذف العرض",
      variant: "danger",
    });
    if (confirmed) {
      try {
        const res = await fetch(`/api/admin/banners?id=${encodeURIComponent(id)}`, {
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
      {/* 📊 1. شريط المؤشرات الرقمي العلوي (Mini-KPI Strip) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#4A0E17]/40 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي البانرات النشطة</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17] shrink-0">
              <ImageIcon className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-stone-900 font-mono tabular-nums tracking-tight">
            {stats.total} <span className="text-xs font-bold font-sans text-stone-500">بانر</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#4A0E17]/80 to-[#4A0E17]/15" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#C59B27]/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">بانرات موجّهة لأقسام</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-200/60 flex items-center justify-center text-[#C59B27] shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-amber-800 font-mono tabular-nums tracking-tight">
            {stats.linked} <span className="text-xs font-bold font-sans text-stone-500">عرض</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#C59B27] to-amber-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-emerald-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">بانرات عرض عام</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-200/60 flex items-center justify-center text-emerald-700 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-800 font-mono tabular-nums tracking-tight">
            {stats.general} <span className="text-xs font-bold font-sans text-stone-500">عرض</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>
      </div>

      {/* 📝 2. نموذج إضافة / تعديل البانر بترويسة عنابية متدرجة */}
      <form
        onSubmit={handleSaveBanner}
        className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden"
      >
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
              {editingBannerId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {editingBannerId ? "تعديل بيانات العرض الترويجي" : "إضافة بانر / عرض ترويجي جديد"}
              </h3>
              <p className="text-[10.5px] text-[#E5C058]/90 font-bold">
                يظهر في شريط العروض الرئيسي بالواجهة مع خيار التوجيه المباشر للقسم
              </p>
            </div>
          </div>

          {editingBannerId && (
            <button
              type="button"
              onClick={() => {
                setEditingBannerId(null);
                setNewBanner({
                  title_ar: "",
                  title_en: "",
                  subtitle_ar: "",
                  subtitle_en: "",
                  tag_ar: "عرض حصري",
                  image_url: "",
                  target_category_slug: "",
                });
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
              <label className="block font-bold text-stone-700 mb-1">العنوان بالعربي (اختياري):</label>
              <textarea
                rows={2}
                placeholder={"سارما ملكية\nفستق عنتاب خالص"}
                value={newBanner.title_ar}
                onChange={(e) => handleBannerTitleArChange(e.target.value)}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-bold resize-none focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div>
              <label className="flex items-center justify-between font-bold text-stone-700 mb-1">
                <span>العنوان بالإنجليزي (ترجمة فورية):</span>
                <Wand2 className="w-3 h-3 text-[#C59B27]" />
              </label>
              <textarea
                rows={2}
                placeholder={"ROYAL SARMA.\nPURE ANTEP PISTACHIO."}
                value={newBanner.title_en}
                onChange={(e) => setNewBanner({ ...newBanner, title_en: e.target.value })}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-bold uppercase resize-none focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1">الوصف المختصر (عربي):</label>
              <input
                type="text"
                placeholder="رولات خضراء فاخرة بأكثر من 85% فستق نقي"
                value={newBanner.subtitle_ar}
                onChange={(e) => handleBannerSubtitleArChange(e.target.value)}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div>
              <label className="flex items-center justify-between font-bold text-stone-700 mb-1">
                <span>الوصف المختصر بالإنجليزي:</span>
                <Wand2 className="w-3 h-3 text-[#C59B27]" />
              </label>
              <input
                type="text"
                placeholder="Royal green rolls with over 85% pure Antep pistachios."
                value={newBanner.subtitle_en}
                onChange={(e) => setNewBanner({ ...newBanner, subtitle_en: e.target.value })}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold mb-1 text-xs text-stone-700">
                توجيه العميل عند النقر على هذا الإعلان (اختياري):
              </label>
              <select
                value={newBanner.target_category_slug || ""}
                onChange={(e) => setNewBanner({ ...newBanner, target_category_slug: e.target.value })}
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-bold text-xs cursor-pointer focus:outline-hidden focus:border-[#4A0E17]"
              >
                <option value="">بدون توجيه (عرض الصفحة الرئيسية فقط)</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    الانتقال فوراً لقسم: {cat.name_ar} ({cat.slug})
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 space-y-1.5">
              <label className="block font-bold text-stone-700">صورة العرض *:</label>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="flex items-center gap-1.5 px-4 py-2.5 bg-[#4A0E17] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#36070E] shrink-0 transition">
                  <Upload className="w-3.5 h-3.5 text-[#E5C058]" />
                  <span>{uploadingImage ? "جاري الرفع..." : "رفع من الجهاز"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  placeholder="رابط الصورة أو مسار الملف..."
                  value={newBanner.image_url}
                  onChange={(e) => setNewBanner({ ...newBanner, image_url: e.target.value })}
                  className="flex-1 min-w-[200px] bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17]"
                />
                {newBanner.image_url && (
                  <div className="relative w-12 h-10 rounded-xl overflow-hidden border border-stone-200 bg-stone-100 shrink-0">
                    <Image src={newBanner.image_url} alt="" fill sizes="48px" className="object-cover" />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting || uploadingImage}
              className={`px-6 py-2.5 text-white rounded-xl text-xs font-black shadow cursor-pointer flex items-center gap-2 transition disabled:opacity-50 ${
                editingBannerId
                  ? "bg-amber-700 hover:bg-amber-800"
                  : "bg-[#4A0E17] hover:bg-[#36070E]"
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : editingBannerId ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
              )}
              <span>{editingBannerId ? "حفظ تعديلات العرض" : "نشر العرض"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 🖼️ 3. بطاقات البانرات الهندسية */}
      {banners.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <ImageIcon className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لا توجد عروض أو بانرات منشورة حالياً.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {banners.map((b) => {
            const targetCatName = b.target_category_slug
              ? categoryNameMap.get(b.target_category_slug) || b.target_category_slug
              : null;

            return (
              <article
                key={b.id}
                className="bg-white rounded-2xl border border-stone-200/90 shadow-2xs overflow-hidden flex flex-col transition hover:border-[#C59B27]/60 hover:shadow-md"
              >
                {/* إطار عرض نظيف لصورة البانر */}
                <div className="relative h-44 w-full bg-[#32060B] overflow-hidden border-b border-stone-200/70">
                  <Image
                    src={b.image_url}
                    alt={b.title_ar || b.title_en || "Banner"}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />

                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-50/95 text-emerald-800 border border-emerald-200 shadow-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    <span>نشط بالواجهة</span>
                  </span>

                  {b.tag_ar && (
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-black bg-[#32060B]/90 text-[#E5C058] border border-[#C59B27]/50">
                      {b.tag_ar}
                    </span>
                  )}
                </div>

                {/* تفاصيل العنوان والتوجيه */}
                <div className="p-4 flex-1 space-y-2">
                  <h4 className="font-black text-sm text-stone-900 line-clamp-2 leading-snug">
                    {b.title_ar || b.title_en || "بانر ترويجي"}
                  </h4>
                  {(b.subtitle_ar || b.subtitle_en) && (
                    <p className="text-xs text-stone-500 font-medium line-clamp-2">
                      {b.subtitle_ar || b.subtitle_en}
                    </p>
                  )}

                  <div className="pt-1 flex items-center gap-1.5 text-[11px] font-bold">
                    <Link2 className="w-3.5 h-3.5 text-[#C59B27] shrink-0" />
                    <span className="text-stone-600 truncate">
                      {targetCatName ? `يوجّه إلى قسم: ${targetCatName}` : "عرض عام في الصفحة الرئيسية"}
                    </span>
                  </div>
                </div>

                {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(b.id);
                      setNewBanner({
                        title_ar: b.title_ar || "",
                        title_en: b.title_en || "",
                        subtitle_ar: b.subtitle_ar || "",
                        subtitle_en: b.subtitle_en || "",
                        tag_ar: b.tag_ar || "عرض حصري",
                        image_url: b.image_url || "",
                        target_category_slug: b.target_category_slug || "",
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
                    onClick={() => handleDeleteBanner(b.id)}
                    className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
