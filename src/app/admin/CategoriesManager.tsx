"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  Plus,
  Trash2,
  Edit3,
  Upload,
  Loader2,
  Check,
  Wand2,
  ArrowUp,
  ArrowDown,
  Layers,
  X,
} from "lucide-react";
import { translateToGourmetEnglish, generateCleanSlug } from "@/lib/gourmetTranslator";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface CategoryItem {
  id: string;
  slug: string;
  name_ar: string;
  name_en: string;
  image_url: string;
  sort_order?: number;
}

interface CategoriesManagerProps {
  categories: CategoryItem[];
  fetchData: () => Promise<void>;
}

export const CategoriesManager: React.FC<CategoriesManagerProps> = ({
  categories,
  fetchData,
}) => {
  const { showToast, confirmAction } = useAdminFeedback();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [newCat, setNewCat] = useState({
    slug: "",
    name_ar: "",
    name_en: "",
    image_url: "",
    sort_order: 1,
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [movingId, setMovingId] = useState<string | null>(null);

  const resetForm = () => {
    setEditingCatId(null);
    setNewCat({
      slug: "",
      name_ar: "",
      name_en: "",
      image_url: "",
      sort_order: categories.length + 1,
    });
  };

  const handleCategoryNameArChange = (value: string) => {
    const translated = translateToGourmetEnglish(value);
    setNewCat((prev) => ({
      ...prev,
      name_ar: value,
      name_en: translated,
      slug: generateCleanSlug(translated),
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
      formData.append("target", "category");

      const res = await fetch("/api/upload", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "فشل رفع الصورة");

      setNewCat((prev) => ({ ...prev, image_url: data.url }));
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ غير متوقع";
      showToast("خطأ أثناء رفع الصورة: " + message, "error");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCat.name_ar || !newCat.image_url) {
      showToast("يرجى إدخال اسم القسم وصورته", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        slug: newCat.slug.trim() || generateCleanSlug(newCat.name_en || newCat.name_ar),
        name_ar: newCat.name_ar.trim(),
        name_en: newCat.name_en.trim() || newCat.name_ar.trim(),
        image_url: newCat.image_url.trim(),
        sort_order: Number(newCat.sort_order) || categories.length + 1,
      };

      if (editingCatId) {
        const res = await fetch("/api/admin/categories", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingCatId, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");
        showToast("تم تحديث بيانات القسم بنجاح! ✏️", "success");
      } else {
        const res = await fetch("/api/admin/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء الإضافة");
        showToast("تمت إضافة القسم بنجاح! 🎉", "success");
      }

      resetForm();
      setIsFormOpen(false);
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ القسم: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف القسم نهائياً",
      message: "هل أنت متأكد من الحذف النهائي لهذا القسم؟",
      confirmText: "حذف القسم",
      variant: "danger",
    });
    if (confirmed) {
      try {
        const res = await fetch(`/api/admin/categories?id=${encodeURIComponent(id)}`, {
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

  // تبديل ترتيب قسمين بضغطة زر
  const handleSwapOrder = async (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const currentCat = categories[index];
    const targetCat = categories[targetIndex];

    setMovingId(currentCat.id);
    try {
      const currentOrder = currentCat.sort_order ?? index + 1;
      const targetOrder = targetCat.sort_order ?? targetIndex + 1;

      const newCurrentOrder =
        currentOrder === targetOrder
          ? direction === "up"
            ? targetOrder - 1
            : targetOrder + 1
          : targetOrder;
      const newTargetOrder = currentOrder;

      const res = await fetch("/api/admin/categories", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          swap: [
            { id: currentCat.id, sort_order: newCurrentOrder },
            { id: targetCat.id, sort_order: newTargetOrder },
          ],
        }),
      });
      if (!res.ok) throw new Error("فشل تعديل الترتيب");

      await fetchData();
    } catch (err) {
      console.error("فشل تعديل الترتيب:", err);
    } finally {
      setMovingId(null);
    }
  };

  return (
    <div className="space-y-5 select-none">
      {/* 🧭 1. شريط علوي موحّد */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200/80 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#4A0E17]/10 text-[#4A0E17] border border-[#C59B27]/30 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-[#4A0E17]" />
          </div>
          <div>
            <h3 className="text-sm font-black text-[#4A0E17] flex items-center gap-2">
              <span>أقسام وتصنيفات المتجر</span>
              <span className="text-xs font-mono tabular-nums bg-[#FAF5ED] border border-[#C59B27]/40 text-[#4A0E17] px-2 py-0.5 rounded-lg">
                {categories.length}
              </span>
            </h3>
            <p className="text-[11px] text-stone-500 font-medium">
              تحكّم بأسماء الأقسام، الصور المفرغة، وترتيب ظهورها في الواجهة
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isFormOpen && !editingCatId) {
              setIsFormOpen(false);
            } else {
              resetForm();
              setIsFormOpen(true);
            }
          }}
          className="px-4 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-black shadow-xs transition flex items-center gap-1.5 border border-[#C59B27]/40 cursor-pointer active:scale-95 shrink-0"
        >
          {isFormOpen && !editingCatId ? (
            <>
              <X className="w-4 h-4 text-[#E5C058]" />
              <span>إخفاء النموذج</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4 text-[#E5C058]" />
              <span>إضافة قسم جديد</span>
            </>
          )}
        </button>
      </div>

      {/* 📝 2. نموذج إضافة / تعديل القسم بترويسة عنابية متدرجة */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveCategory}
          className="bg-white rounded-2xl border border-[#C59B27]/40 shadow-md overflow-hidden animate-in fade-in duration-200"
        >
          <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058]">
                {editingCatId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-sm font-black text-white">
                  {editingCatId ? "تعديل بيانات القسم الحالي" : "إضافة قسم جديد للمتجر"}
                </h3>
                <p className="text-[10px] text-[#E5C058]/90 font-bold">
                  الاسم العربي والإنجليزي وترتيب الظهور وصورة القسم
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                resetForm();
                setIsFormOpen(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>إغلاق</span>
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">اسم القسم بالعربي *:</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: بقلاوة عنتابية"
                  value={newCat.name_ar}
                  onChange={(e) => handleCategoryNameArChange(e.target.value)}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-bold focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-bold text-stone-700 mb-1">
                  <span>الاسم بالإنجليزي:</span>
                  <Wand2 className="w-3 h-3 text-[#C59B27]" />
                </label>
                <input
                  type="text"
                  placeholder="Antep Signature Baklava"
                  value={newCat.name_en}
                  onChange={(e) => setNewCat({ ...newCat, name_en: e.target.value })}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">معرّف الرابط (Slug):</label>
                <input
                  type="text"
                  dir="ltr"
                  placeholder="antep-signature-baklava"
                  value={newCat.slug}
                  onChange={(e) => setNewCat({ ...newCat, slug: e.target.value })}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-mono font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
                />
              </div>

              {/* 🌟 حقل ترتيب العرض باستخدام NumericInput */}
              <div>
                <label className="block font-bold mb-1 text-[#4A0E17]">
                  ترتيب الظهور (1 = الأول):
                </label>
                <NumericInput
                  allowDecimal={false}
                  min={0}
                  showSteppers
                  value={newCat.sort_order}
                  onChange={(val) => {
                    const parsed = val === "" ? 0 : Number(val);
                    setNewCat({ ...newCat, sort_order: Number.isFinite(parsed) ? parsed : 0 });
                  }}
                  ariaLabel="ترتيب الظهور"
                />
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="block font-bold text-stone-700">صورة القسم مفرغة PNG *:</label>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 px-4 py-2.5 bg-[#4A0E17] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#36070E] transition shrink-0">
                    <Upload className="w-4 h-4 text-[#E5C058]" />
                    <span>{uploadingImage ? "جاري الرفع..." : "اختر صورة مفرغة"}</span>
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
                    value={newCat.image_url}
                    onChange={(e) => setNewCat({ ...newCat, image_url: e.target.value })}
                    className="flex-1 min-w-[200px] bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17]"
                  />
                  {newCat.image_url && (
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-stone-200 bg-[#FAF5ED] shrink-0">
                      <Image src={newCat.image_url} alt="" fill sizes="44px" className="object-contain p-1" />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setIsFormOpen(false);
                }}
                className="px-4 py-2.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isSubmitting || uploadingImage}
                className={`px-6 py-2.5 text-white rounded-xl text-xs font-black shadow transition cursor-pointer flex items-center gap-2 disabled:opacity-50 ${
                  editingCatId
                    ? "bg-amber-700 hover:bg-amber-800"
                    : "bg-[#4A0E17] hover:bg-[#36070E]"
                }`}
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : editingCatId ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
                )}
                <span>{editingCatId ? "حفظ التعديلات" : "حفظ القسم"}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 🗂️ 3. بطاقات الأقسام الهندسية */}
      {categories.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Layers className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لا توجد أقسام مضافة حالياً.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {categories.map((cat, index) => (
            <article
              key={cat.id}
              className="bg-white rounded-2xl border border-stone-200/80 shadow-2xs overflow-hidden flex flex-col transition hover:border-[#C59B27]/60 hover:shadow-md"
            >
              {/* الترويسة مع شارة ترتيب الظهور وأزرار التقديم والتأخير */}
              <div className="px-4 py-2.5 bg-[#FAF5ED]/80 border-b border-stone-200/70 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-[#4A0E17] text-[#E5C058] text-[11px] font-mono font-black tabular-nums">
                  #{cat.sort_order ?? index + 1}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0 || movingId === cat.id}
                    onClick={() => handleSwapOrder(index, "up")}
                    title="تقديم للبداية"
                    className="w-7 h-7 rounded-lg bg-white border border-stone-200 hover:bg-[#4A0E17] hover:text-white hover:border-[#4A0E17] disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer text-stone-600"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === categories.length - 1 || movingId === cat.id}
                    onClick={() => handleSwapOrder(index, "down")}
                    title="تأخير للنهاية"
                    className="w-7 h-7 rounded-lg bg-white border border-stone-200 hover:bg-[#4A0E17] hover:text-white hover:border-[#4A0E17] disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition cursor-pointer text-stone-600"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* محتوى البطاقة */}
              <div className="p-4 flex items-center gap-3.5 flex-1">
                <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#FAF5ED] border border-stone-200/70 shrink-0">
                  <Image
                    src={cat.image_url}
                    alt={cat.name_ar}
                    fill
                    sizes="64px"
                    className="object-contain p-1.5"
                  />
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <h4 className="font-black text-sm text-stone-900 truncate">{cat.name_ar}</h4>
                  <span className="text-[11px] text-stone-500 font-medium block truncate">
                    {cat.name_en}
                  </span>
                  <span
                    dir="ltr"
                    className="inline-block text-[10px] font-mono font-bold text-stone-500 bg-[#FAF5ED] border border-stone-200/70 px-2 py-0.5 rounded-md truncate max-w-full"
                  >
                    /{cat.slug}
                  </span>
                </div>
              </div>

              {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
              <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(cat.id);
                    setNewCat({
                      slug: cat.slug,
                      name_ar: cat.name_ar,
                      name_en: cat.name_en,
                      image_url: cat.image_url,
                      sort_order: cat.sort_order ?? index + 1,
                    });
                    setIsFormOpen(true);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="h-9 bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200 hover:border-amber-300 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-95"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>تعديل</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat.id)}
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
