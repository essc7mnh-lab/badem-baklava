"use client";

import React, { useState, useMemo } from "react";
import Image from "next/image";
import {
  Plus,
  Trash2,
  Edit3,
  ImageIcon,
  Upload,
  Loader2,
  Wand2,
  Check,
  Eye,
  EyeOff,
  X,
  Scale,
  Coffee,
  Search,
  Package,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  translateToGourmetEnglish,
  QUICK_INGREDIENT_ICONS,
} from "@/lib/gourmetTranslator";
import type { CategoryItem } from "./CategoriesManager";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface WeightPrices {
  quarter?: number | string;
  half?: number | string;
  kilo?: number | string;
}

export interface ProductItem {
  id: string;
  title_ar: string;
  title_en: string;
  category_slug: string;
  base_price: number | string;
  original_price?: number | string | null;
  weight_prices?: WeightPrices | null;
  image_url?: string;
  images?: string[];
  is_available?: boolean;
  has_weights?: boolean;
  description_ar?: string | null;
  description_en?: string | null;
  ingredients?: { nameAr: string; nameEn: string; icon: string }[];
}

interface ProductsManagerProps {
  products: ProductItem[];
  categories: CategoryItem[];
  fetchData: () => Promise<void>;
  setProducts: React.Dispatch<React.SetStateAction<ProductItem[]>>;
}

export const ProductsManager: React.FC<ProductsManagerProps> = ({
  products,
  categories,
  fetchData,
  setProducts,
}) => {
  const { showToast, confirmAction } = useAdminFeedback();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [newProd, setNewProd] = useState({
    title_ar: "",
    title_en: "",
    category_slug: categories[0]?.slug || "",
    base_price: "",
    original_price: "",
    image_url: "",
    is_available: true,
    has_weights: true,
    description_ar: "",
    description_en: "",
  });

  // حالات أسعار الأوزان الثلاثة
  const [weightPricesInput, setWeightPricesInput] = useState({
    quarter: "",
    half: "",
    kilo: "",
  });

  const [productImages, setProductImages] = useState<string[]>([]);
  const [productIngredients, setProductIngredients] = useState<
    { nameAr: string; nameEn: string; icon: string }[]
  >([]);
  const [currIngNameAr, setCurrIngNameAr] = useState("");
  const [currIngNameEn, setCurrIngNameEn] = useState("");
  const [currIngIcon, setCurrIngIcon] = useState("🥜");

  const [inlineEditingPriceId, setInlineEditingPriceId] = useState<string | null>(null);
  const [tempPriceValue, setTempPriceValue] = useState<string>("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // البحث والفلترة
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.slug, c.name_ar);
    }
    return map;
  }, [categories]);

  const stats = useMemo(() => {
    let available = 0;
    let unavailable = 0;
    let weighted = 0;
    for (const p of products) {
      if (p.is_available ?? true) available++;
      else unavailable++;
      if (p.has_weights ?? true) weighted++;
    }
    return {
      total: products.length,
      available,
      unavailable,
      weighted,
    };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === "all" || p.category_slug === selectedCategory;
      if (!matchCat) return false;
      if (!q) return true;
      const catLabel = (categoryNameMap.get(p.category_slug) || "").toLowerCase();
      return (
        (p.title_ar || "").toLowerCase().includes(q) ||
        (p.title_en || "").toLowerCase().includes(q) ||
        catLabel.includes(q)
      );
    });
  }, [products, searchQuery, selectedCategory, categoryNameMap]);

  const resetForm = () => {
    setEditingProdId(null);
    setNewProd({
      title_ar: "",
      title_en: "",
      category_slug: categories[0]?.slug || "",
      base_price: "",
      original_price: "",
      image_url: "",
      is_available: true,
      has_weights: true,
      description_ar: "",
      description_en: "",
    });
    setWeightPricesInput({ quarter: "", half: "", kilo: "" });
    setProductImages([]);
    setProductIngredients([]);
  };

  const handleProductNameArChange = (value: string) => {
    const translated = translateToGourmetEnglish(value);
    setNewProd((prev) => ({
      ...prev,
      title_ar: value,
      title_en: translated,
    }));
  };

  const handleProductDescArChange = (value: string) => {
    const translated = translateToGourmetEnglish(value);
    setNewProd((prev) => ({
      ...prev,
      description_ar: value,
      description_en: translated,
    }));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingImage(true);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 5 * 1024 * 1024) {
          showToast(`الملف ${file.name} كبير جداً، الحد الأقصى المسموح به هو 5 ميجابايت`, "error");
          continue;
        }

        const formData = new FormData();
        formData.append("file", file);
        formData.append("target", "product");

        const res = await fetch("/api/upload", { method: "POST", body: formData });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || "فشل رفع الصورة");

        setProductImages((prev) => [...prev, data.url]);
        setNewProd((prev) => ({
          ...prev,
          image_url: prev.image_url || data.url,
        }));
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ غير متوقع";
      showToast("خطأ أثناء رفع الصورة: " + message, "error");
    } finally {
      setUploadingImage(false);
      e.target.value = "";
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const primaryImg = productImages[0] || newProd.image_url.trim();

    // السعر الأساسي هو سعر الربع كيلو (في حالة الأوزان) أو سعر الحبة (في حالة الفردي)
    const effectiveBasePrice = newProd.has_weights
      ? weightPricesInput.quarter || newProd.base_price
      : newProd.base_price;

    const parsedBasePrice = parseFloat(String(effectiveBasePrice).replace(/[,،]/g, "."));
    const parsedOriginalPrice = newProd.original_price
      ? parseFloat(String(newProd.original_price).replace(/[,،]/g, "."))
      : null;

    if (!newProd.title_ar || isNaN(parsedBasePrice) || parsedBasePrice <= 0 || !primaryImg) {
      showToast("يرجى إكمال بيانات الصنف والسعر وصورة واحدة على الأقل.", "error");
      return;
    }

    // تجهيز أسعار الأوزان الثلاثة
    const customWeightPrices = newProd.has_weights
      ? {
          quarter: parsedBasePrice,
          half: parseFloat(
            String(weightPricesInput.half || parsedBasePrice * 1.85).replace(/[,،]/g, ".")
          ),
          kilo: parseFloat(
            String(weightPricesInput.kilo || parsedBasePrice * 3.5).replace(/[,،]/g, ".")
          ),
        }
      : null;

    setIsSubmitting(true);
    try {
      const finalImagesList = productImages.length > 0 ? productImages : [primaryImg];

      const payload = {
        title_ar: newProd.title_ar.trim(),
        title_en: newProd.title_en.trim() || translateToGourmetEnglish(newProd.title_ar),
        category_slug: newProd.category_slug || (categories[0]?.slug ?? "baklava"),
        base_price: parsedBasePrice,
        original_price: parsedOriginalPrice,
        weight_prices: customWeightPrices,
        has_discount: Boolean(parsedOriginalPrice && parsedOriginalPrice > parsedBasePrice),
        image_url: primaryImg,
        images: finalImagesList,
        is_available: Boolean(newProd.is_available),
        has_weights: Boolean(newProd.has_weights),
        description_ar: newProd.description_ar.trim(),
        description_en: newProd.description_en.trim(),
        ingredients: productIngredients,
      };

      if (editingProdId) {
        const res = await fetch("/api/admin/products", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingProdId, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");
        showToast("تم تحديث المنتج وأسعاره بنجاح! ✏️", "success");
      } else {
        const res = await fetch("/api/admin/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء الحفظ");
        showToast("تم حفظ المنتج الجديد وأسعار أوزانه بنجاح!", "success");
      }

      resetForm();
      setIsFormOpen(false);
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ المنتج: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveQuickPrice = async (prodId: string) => {
    const cleanNum = parseFloat(tempPriceValue.replace(/[,،]/g, "."));
    if (isNaN(cleanNum) || cleanNum <= 0) {
      showToast("يرجى إدخال سعر صحيح أكبر من الصفر.", "error");
      return;
    }

    setProducts((prev) =>
      prev.map((item) => (item.id === prodId ? { ...item, base_price: cleanNum } : item))
    );
    setInlineEditingPriceId(null);

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: prodId, payload: { base_price: cleanNum } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التحديث");
    } catch (err: unknown) {
      console.error("Failed to update quick price:", err);
      showToast("تعذر تحديث السعر، يرجى المحاولة مرة أخرى.", "error");
      await fetchData();
    }
  };

  const handleQuickToggleAvailability = async (product: ProductItem) => {
    const nextStatus = !(product.is_available ?? true);

    setProducts((prev) =>
      prev.map((p) => (p.id === product.id ? { ...p, is_available: nextStatus } : p))
    );

    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: product.id, payload: { is_available: nextStatus } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التحديث");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل التحديث";
      showToast("تعذر تحديث حالة الصنف: " + msg, "error");
      await fetchData();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف المنتج نهائياً",
      message: "هل أنت متأكد من حذف هذا المنتج نهائياً؟",
      confirmText: "حذف المنتج",
      variant: "danger",
    });
    if (confirmed) {
      try {
        const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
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

  const startEditProduct = (p: ProductItem) => {
    setEditingProdId(p.id);
    setNewProd({
      title_ar: p.title_ar || "",
      title_en: p.title_en || "",
      category_slug: p.category_slug || categories[0]?.slug || "",
      base_price: p.base_price ? String(p.base_price) : "",
      original_price: p.original_price ? String(p.original_price) : "",
      image_url: p.image_url || "",
      is_available: p.is_available ?? true,
      has_weights: p.has_weights ?? true,
      description_ar: p.description_ar || "",
      description_en: p.description_en || "",
    });
    setWeightPricesInput({
      quarter: String(p.weight_prices?.quarter || p.base_price || ""),
      half: String(p.weight_prices?.half || ""),
      kilo: String(p.weight_prices?.kilo || ""),
    });
    setProductImages(
      Array.isArray(p.images) ? p.images : p.image_url ? [p.image_url] : []
    );
    setProductIngredients(p.ingredients || []);
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-5 select-none">
      {/* 📊 1. شريط المؤشرات الرقمي العلوي (Mini-KPI Strip) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#4A0E17]/40 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي الأصناف</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17] shrink-0">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-stone-900 font-mono tabular-nums tracking-tight">
            {stats.total} <span className="text-xs font-bold font-sans text-stone-500">صنف</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#4A0E17]/80 to-[#4A0E17]/15" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-emerald-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">متوفر للطلب</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-200/60 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-800 font-mono tabular-nums tracking-tight">
            {stats.available} <span className="text-xs font-bold font-sans text-stone-500">صنف</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-rose-300 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">غير متوفر</span>
            <div className="w-8 h-8 rounded-xl bg-rose-500/10 border border-rose-200/60 flex items-center justify-center text-rose-600 shrink-0">
              <XCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-rose-700 font-mono tabular-nums tracking-tight">
            {stats.unavailable} <span className="text-xs font-bold font-sans text-stone-500">صنف</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-rose-500/80 to-rose-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#C59B27]/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">أصناف بالأوزان</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-200/60 flex items-center justify-center text-[#C59B27] shrink-0">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-amber-800 font-mono tabular-nums tracking-tight">
            {stats.weighted} <span className="text-xs font-bold font-sans text-stone-500">صنف</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#C59B27] to-amber-100" />
        </div>
      </div>

      {/* 🔍 2. شريط الأدوات والبحث وفلترة الأقسام الموحّد */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200/80 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم الصنف (عربي أو إنجليزي) أو القسم..."
              className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl pr-10 pl-12 py-2.5 text-xs font-bold text-stone-800 placeholder:text-stone-400 focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
            />
            <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-black text-stone-400 hover:text-[#4A0E17] cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (isFormOpen && !editingProdId) {
                setIsFormOpen(false);
              } else {
                resetForm();
                setIsFormOpen(true);
              }
            }}
            className="px-4 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-black shadow-xs transition flex items-center justify-center gap-1.5 border border-[#C59B27]/40 cursor-pointer active:scale-95 shrink-0"
          >
            {isFormOpen && !editingProdId ? (
              <>
                <X className="w-4 h-4 text-[#E5C058]" />
                <span>إخفاء النموذج</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4 text-[#E5C058]" />
                <span>إضافة منتج جديد</span>
              </>
            )}
          </button>
        </div>

        {/* فلاتر الأقسام */}
        <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-stone-100">
          <span className="text-[11px] font-bold text-stone-400">تصفية بالقسم:</span>
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={`px-3 py-1.5 rounded-full text-xs font-black transition inline-flex items-center gap-1.5 cursor-pointer border ${
              selectedCategory === "all"
                ? "bg-[#4A0E17] text-white border-[#4A0E17] shadow-xs"
                : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40 hover:text-[#4A0E17]"
            }`}
          >
            <span>الكل</span>
            <span
              className={`text-[10px] font-mono tabular-nums px-1.5 rounded-full ${
                selectedCategory === "all" ? "bg-white/15 text-[#E5C058]" : "bg-white text-stone-500"
              }`}
            >
              {products.length}
            </span>
          </button>

          {categories.map((cat) => {
            const count = products.filter((p) => p.category_slug === cat.slug).length;
            const isActive = selectedCategory === cat.slug;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`px-3 py-1.5 rounded-full text-xs font-black transition inline-flex items-center gap-1.5 cursor-pointer border ${
                  isActive
                    ? "bg-[#4A0E17] text-white border-[#4A0E17] shadow-xs"
                    : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40 hover:text-[#4A0E17]"
                }`}
              >
                <span>{cat.name_ar}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 rounded-full ${
                    isActive ? "bg-white/15 text-[#E5C058]" : "bg-white text-stone-500"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 📝 3. نموذج إضافة / تعديل المنتج بترويسة عنابية متدرجة */}
      {isFormOpen && (
        <form
          onSubmit={handleSaveProduct}
          className="bg-white rounded-2xl border border-[#C59B27]/40 shadow-md overflow-hidden animate-in fade-in duration-200"
        >
          <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058]">
                {editingProdId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              </div>
              <div>
                <h3 className="text-sm font-black text-white">
                  {editingProdId ? "تعديل بيانات وأسعار المنتج الحالي" : "إضافة منتج فاخر وتحديد أسعاره"}
                </h3>
                <p className="text-[10px] text-[#E5C058]/90 font-bold">
                  تعبئة تفاصيل الصنف والأسعار والصور والمكونات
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
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">اسم الصنف بالعربي *:</label>
                <input
                  type="text"
                  required
                  placeholder="مثال: بقلاوة عنتابية بالفستق"
                  value={newProd.title_ar}
                  onChange={(e) => handleProductNameArChange(e.target.value)}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-bold focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-bold text-stone-700 mb-1">
                  <span>الاسم بالإنجليزي (ترجمة فورية):</span>
                  <Wand2 className="w-3 h-3 text-[#C59B27]" />
                </label>
                <input
                  type="text"
                  placeholder="Antep Pistachio Baklava"
                  value={newProd.title_en}
                  onChange={(e) => setNewProd({ ...newProd, title_en: e.target.value })}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-medium focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">القسم / التصنيف *:</label>
                <select
                  value={newProd.category_slug}
                  onChange={(e) => setNewProd({ ...newProd, category_slug: e.target.value })}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-bold cursor-pointer focus:outline-hidden focus:border-[#4A0E17]"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name_ar}
                    </option>
                  ))}
                </select>
              </div>

              {/* 🌟 زر التبديل بين نظام البيع بالأوزان أو البيع الفردي */}
              <div className="md:col-span-3 p-3.5 bg-[#FAF5ED]/80 border border-stone-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="font-black text-xs text-[#4A0E17] flex items-center gap-1.5">
                    <Scale className="w-4 h-4 text-[#C59B27]" />
                    <span>طريقة بيع وتسعير هذا المنتج:</span>
                  </span>
                  <p className="text-[11px] text-stone-500 font-medium mt-0.5">
                    {newProd.has_weights
                      ? "مفعّل بالأوزان: تحديد سعر خاص لكل وزن (ربع / نصف / كيلو) يدخل في السلة بدقة."
                      : "مفعّل بيع فردي: سعر موحد وثابت للقطعة أو الحبة الواحدة."}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setNewProd({ ...newProd, has_weights: true })}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      newProd.has_weights
                        ? "bg-[#4A0E17] text-[#E5C058] shadow-xs"
                        : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    <Scale className="w-3.5 h-3.5" />
                    <span>نظام الأوزان</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewProd({ ...newProd, has_weights: false })}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                      !newProd.has_weights
                        ? "bg-[#4A0E17] text-[#E5C058] shadow-xs"
                        : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    <Coffee className="w-3.5 h-3.5" />
                    <span>بيع فردي / بالحبة</span>
                  </button>
                </div>
              </div>

              {/* 🏷️ حقول الأسعار باستخدام NumericInput */}
              {newProd.has_weights ? (
                <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl">
                  <div>
                    <label className="block font-bold text-stone-800 mb-1">
                      سعر ربع كيلو (250g) * (ر.س):
                    </label>
                    <NumericInput
                      allowDecimal
                      suffix="ر.س"
                      min={0}
                      step={0.5}
                      required
                      placeholder="مثال: 35"
                      value={weightPricesInput.quarter || newProd.base_price}
                      onChange={(val) => {
                        setWeightPricesInput({ ...weightPricesInput, quarter: val });
                        setNewProd({ ...newProd, base_price: val });
                      }}
                      className="bg-white"
                      ariaLabel="سعر ربع كيلو"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-800 mb-1">
                      سعر نصف كيلو (500g) * (ر.س):
                    </label>
                    <NumericInput
                      allowDecimal
                      suffix="ر.س"
                      min={0}
                      step={0.5}
                      required
                      placeholder="مثال: 65"
                      value={weightPricesInput.half}
                      onChange={(val) => setWeightPricesInput({ ...weightPricesInput, half: val })}
                      className="bg-white"
                      ariaLabel="سعر نصف كيلو"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-stone-800 mb-1">
                      سعر 1 كيلو فاخر (1000g) * (ر.س):
                    </label>
                    <NumericInput
                      allowDecimal
                      suffix="ر.س"
                      min={0}
                      step={0.5}
                      required
                      placeholder="مثال: 120"
                      value={weightPricesInput.kilo}
                      onChange={(val) => setWeightPricesInput({ ...weightPricesInput, kilo: val })}
                      className="bg-white"
                      ariaLabel="سعر 1 كيلو"
                    />
                  </div>
                </div>
              ) : (
                <div className="md:col-span-2 p-3.5 bg-blue-50/60 border border-blue-200/80 rounded-2xl">
                  <label className="block font-bold text-stone-800 mb-1">
                    سعر الحبة / القطعة الواحدة * (ر.س):
                  </label>
                  <NumericInput
                    allowDecimal
                    suffix="ر.س"
                    min={0}
                    step={0.5}
                    required
                    placeholder="مثال: 12.00"
                    value={newProd.base_price}
                    onChange={(val) => setNewProd({ ...newProd, base_price: val })}
                    className="bg-white"
                    ariaLabel="سعر الحبة أو القطعة الواحدة"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  السعر قبل الخصم (اختياري للعروض):
                </label>
                <input
                  type="text"
                  placeholder="مثال: 140.00"
                  value={newProd.original_price ?? ""}
                  onChange={(e) => setNewProd({ ...newProd, original_price: e.target.value })}
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 font-mono font-bold focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-[#FAF5ED]/70 border border-stone-200 rounded-xl md:col-span-3">
                <div>
                  <span className="font-bold block text-stone-800">حالة التوفر بالمخزون:</span>
                  <span className="text-[10.5px] text-stone-500 font-medium">
                    {newProd.is_available ? "متوفر للطلب الفوري" : "نفذت الكمية مؤقتاً"}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={newProd.is_available}
                  onChange={(e) => setNewProd({ ...newProd, is_available: e.target.checked })}
                  className="w-5 h-5 accent-[#4A0E17] rounded-md cursor-pointer"
                />
              </div>
            </div>

            {/* معرض صور المنتج */}
            <div className="bg-[#FAF5ED]/70 p-4 rounded-2xl border border-stone-200 space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-black text-[#4A0E17]">
                  <ImageIcon className="w-4 h-4 text-[#C59B27]" />
                  <span>صور الصنف (يمكنك رفع أو إضافة عدة صور):</span>
                </label>
                <span className="text-[10px] text-stone-500 font-mono font-bold">
                  {productImages.length} صور مضافة
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 px-3.5 py-2.5 bg-[#4A0E17] text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-[#36070E] transition shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[#E5C058]" />
                  <span>{uploadingImage ? "جاري الرفع..." : "+ رفع صورة جديدة"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploadingImage}
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>

                <div className="flex-1 min-w-[200px] flex gap-2">
                  <input
                    type="text"
                    placeholder="أو الصق رابط صورة هنا واضغط إضافة..."
                    value={newProd.image_url}
                    onChange={(e) => setNewProd({ ...newProd, image_url: e.target.value })}
                    className="flex-1 bg-white border border-stone-200 rounded-xl px-3 py-2 text-xs font-medium focus:outline-hidden focus:border-[#4A0E17]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newProd.image_url.trim()) return;
                      setProductImages((prev) => [...prev, newProd.image_url.trim()]);
                      setNewProd({ ...newProd, image_url: "" });
                    }}
                    className="px-3.5 py-2 bg-stone-800 text-white rounded-xl text-xs font-bold hover:bg-black cursor-pointer"
                  >
                    إضافة الرابط
                  </button>
                </div>
              </div>

              {productImages.length > 0 && (
                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-stone-200/60">
                  {productImages.map((imgUrl, idx) => (
                    <div
                      key={idx}
                      className="relative w-16 h-16 rounded-xl overflow-hidden border-2 border-stone-200 bg-white shadow-2xs"
                    >
                      <Image src={imgUrl} alt="" fill sizes="64px" className="object-cover" />
                      {idx === 0 && (
                        <span className="absolute bottom-0 inset-x-0 bg-[#4A0E17]/90 text-[#E5C058] text-[8px] font-black text-center py-0.5">
                          الرئيسية
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setProductImages((prev) => prev.filter((_, i) => i !== idx))}
                        title="حذف هذه الصورة"
                        className="absolute top-1 right-1 bg-rose-600/90 text-white w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold opacity-85 hover:opacity-100 cursor-pointer transition-opacity"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">الوصف بالعربي:</label>
                <textarea
                  rows={2}
                  value={newProd.description_ar || ""}
                  onChange={(e) => handleProductDescArChange(e.target.value)}
                  placeholder="وصف مكونات ومميزات الصنف بالعربي..."
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl p-2.5 text-xs resize-none focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div>
                <label className="flex items-center justify-between font-bold text-stone-700 mb-1 text-xs">
                  <span>الوصف بالإنجليزي (ترجمة فورية):</span>
                  <Wand2 className="w-3 h-3 text-[#C59B27]" />
                </label>
                <textarea
                  rows={2}
                  value={newProd.description_en || ""}
                  onChange={(e) => setNewProd({ ...newProd, description_en: e.target.value })}
                  placeholder="Gourmet English description..."
                  className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl p-2.5 text-xs resize-none focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>
            </div>

            {/* تفكيك المكونات */}
            <div className="bg-[#FAF5ED]/70 p-4 rounded-2xl border border-stone-200 space-y-3">
              <label className="flex items-center gap-1.5 text-xs font-black text-[#4A0E17]">
                <span>تفكيك المكونات الطبيعية (اختياري):</span>
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-white p-1.5 rounded-xl border border-stone-200">
                  <span className="text-base">{currIngIcon}</span>
                  <select
                    value={currIngIcon}
                    onChange={(e) => setCurrIngIcon(e.target.value)}
                    className="bg-transparent text-xs font-bold focus:outline-hidden cursor-pointer"
                  >
                    {QUICK_INGREDIENT_ICONS.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="اسم المكون (عربي) مثل: سمن بلدي نقي"
                  value={currIngNameAr}
                  onChange={(e) => {
                    setCurrIngNameAr(e.target.value);
                    setCurrIngNameEn(translateToGourmetEnglish(e.target.value));
                  }}
                  className="flex-1 min-w-[140px] bg-white border border-stone-200 rounded-xl p-2 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                />
                <input
                  type="text"
                  placeholder="ترجمة الإنجليزية..."
                  value={currIngNameEn}
                  onChange={(e) => setCurrIngNameEn(e.target.value)}
                  className="flex-1 min-w-[120px] bg-white border border-stone-200 rounded-xl p-2 text-xs focus:outline-hidden focus:border-[#4A0E17]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!currIngNameAr.trim()) return;
                    setProductIngredients((prev) => [
                      ...prev,
                      {
                        nameAr: currIngNameAr.trim(),
                        nameEn: currIngNameEn.trim() || currIngNameAr.trim(),
                        icon: currIngIcon,
                      },
                    ]);
                    setCurrIngNameAr("");
                    setCurrIngNameEn("");
                  }}
                  className="px-3.5 py-2 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-bold cursor-pointer transition"
                >
                  + إضافة مكون
                </button>
              </div>
              {productIngredients.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-200/60">
                  {productIngredients.map((item, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 bg-white border border-stone-300 px-3 py-1 rounded-xl text-xs font-bold text-stone-800"
                    >
                      <span>{item.icon}</span>
                      <span>{item.nameAr}</span>
                      <span className="text-[10px] text-stone-400">({item.nameEn})</span>
                      <button
                        type="button"
                        onClick={() =>
                          setProductIngredients((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-stone-400 hover:text-rose-600 mr-1 text-sm cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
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
                className={`px-6 py-2.5 text-white rounded-xl text-xs font-black shadow cursor-pointer flex items-center gap-2 transition disabled:opacity-50 ${
                  editingProdId
                    ? "bg-amber-700 hover:bg-amber-800"
                    : "bg-[#4A0E17] hover:bg-[#36070E]"
                }`}
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : editingProdId ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
                )}
                <span>{editingProdId ? "حفظ تعديلات المنتج والأسعار" : "حفظ المنتج"}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* 🛍️ 4. بطاقات المنتجات الرقمية الهندسية */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Package className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لا توجد منتجات مطابقة للبحث أو القسم المحدد.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredProducts.map((p) => {
            const isAvail = p.is_available ?? true;
            const isWeighted = p.has_weights ?? true;
            const imagesCount = Array.isArray(p.images) ? p.images.length : p.image_url ? 1 : 0;
            const isEditingThisPrice = inlineEditingPriceId === p.id;
            const customPrices = p.weight_prices;
            const categoryLabel = categoryNameMap.get(p.category_slug) || p.category_slug;

            return (
              <article
                key={p.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col transition hover:shadow-md ${
                  isAvail
                    ? "border-stone-200/90 hover:border-[#C59B27]/60"
                    : "border-rose-200/90 bg-rose-50/20"
                }`}
              >
                {/* صورة المنتج مع شارات الحالة والقسم */}
                <div className="relative h-40 w-full bg-[#FAF5ED] border-b border-stone-100 overflow-hidden">
                  <Image
                    src={p.image_url || "/placeholder-baklava.svg"}
                    alt={p.title_ar}
                    fill
                    sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
                    className={`object-cover transition ${!isAvail ? "grayscale-[35%] opacity-80" : ""}`}
                  />

                  {/* شارة حالة التوفر */}
                  <span
                    className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black shadow-xs border backdrop-blur-xs ${
                      isAvail
                        ? "bg-emerald-50/95 text-emerald-800 border-emerald-200"
                        : "bg-rose-50/95 text-rose-800 border-rose-200"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isAvail ? "bg-emerald-500" : "bg-rose-500"
                      }`}
                    />
                    <span>{isAvail ? "متوفر" : "غير متوفر"}</span>
                  </span>

                  {/* شارة القسم وعدد الصور */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {categoryLabel && (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-[#32060B]/85 text-[#E5C058] border border-[#C59B27]/40 backdrop-blur-xs">
                        {categoryLabel}
                      </span>
                    )}
                    {imagesCount > 1 && (
                      <span className="px-2 py-1 rounded-full text-[10px] font-mono font-black bg-black/65 text-white backdrop-blur-xs">
                        +{imagesCount}
                      </span>
                    )}
                  </div>
                </div>

                {/* تفاصيل المنتج وشبكة الأسعار */}
                <div className="p-4 flex-1 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="font-black text-sm text-stone-900 truncate">{p.title_ar}</h4>
                      <span className="text-[10.5px] text-stone-400 font-medium block truncate">
                        {p.title_en}
                      </span>
                    </div>
                    <span
                      className={`text-[9.5px] px-2 py-0.5 rounded-lg font-black border shrink-0 ${
                        isWeighted
                          ? "bg-amber-50 text-amber-900 border-amber-200"
                          : "bg-blue-50 text-blue-900 border-blue-200"
                      }`}
                    >
                      {isWeighted ? "بالوزن" : "بالحبة"}
                    </span>
                  </div>

                  {/* شبكة الأسعار المصغّرة */}
                  <div className="bg-[#FAF5ED]/75 rounded-xl border border-stone-200/70 p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-stone-500">
                        {isWeighted ? "السعر الأساسي (ربع كيلو):" : "سعر القطعة:"}
                      </span>

                      {isEditingThisPrice ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            dir="ltr"
                            value={tempPriceValue}
                            onChange={(e) => setTempPriceValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleSaveQuickPrice(p.id);
                              if (e.key === "Escape") setInlineEditingPriceId(null);
                            }}
                            autoFocus
                            placeholder="0.00"
                            className="w-16 px-1.5 py-0.5 text-xs font-mono font-bold tabular-nums bg-white border border-[#4A0E17] rounded-lg focus:outline-hidden text-center"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveQuickPrice(p.id)}
                            className="p-1 bg-[#4A0E17] hover:bg-[#34050D] text-white rounded-lg cursor-pointer"
                            title="تأكيد وحفظ السعر"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInlineEditingPriceId(null)}
                            className="p-1 bg-stone-200 hover:bg-stone-300 text-stone-600 rounded-lg cursor-pointer"
                            title="إلغاء"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setInlineEditingPriceId(p.id);
                            setTempPriceValue(String(p.base_price));
                          }}
                          title="انقر لتعديل السعر الأساسي فورياً"
                          className="inline-flex items-center gap-1.5 cursor-pointer group/price"
                        >
                          <span className="text-sm font-black text-[#4A0E17] font-mono tabular-nums group-hover/price:underline">
                            {Number(p.base_price).toFixed(2)} ر.س
                          </span>
                          <Edit3 className="w-3 h-3 text-stone-400 group-hover/price:text-[#C59B27]" />
                        </button>
                      )}
                    </div>

                    {isWeighted && customPrices && (
                      <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-stone-200/70 text-center">
                        <div className="bg-white rounded-lg py-1 px-1.5 border border-stone-200/60">
                          <span className="block text-[9px] font-bold text-stone-400">ربع كيلو</span>
                          <span className="text-[11px] font-black text-[#4A0E17] font-mono tabular-nums">
                            {Number(customPrices.quarter || p.base_price).toFixed(0)} ر.س
                          </span>
                        </div>
                        <div className="bg-white rounded-lg py-1 px-1.5 border border-stone-200/60">
                          <span className="block text-[9px] font-bold text-stone-400">نصف كيلو</span>
                          <span className="text-[11px] font-black text-[#4A0E17] font-mono tabular-nums">
                            {Number(customPrices.half || 0).toFixed(0)} ر.س
                          </span>
                        </div>
                        <div className="bg-white rounded-lg py-1 px-1.5 border border-stone-200/60">
                          <span className="block text-[9px] font-bold text-stone-400">1 كيلو</span>
                          <span className="text-[11px] font-black text-[#4A0E17] font-mono tabular-nums">
                            {Number(customPrices.kilo || 0).toFixed(0)} ر.س
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEditProduct(p)}
                    className="h-9 bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200 hover:border-amber-300 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>تعديل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQuickToggleAvailability(p)}
                    className={`h-9 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 border ${
                      isAvail
                        ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                        : "bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200"
                    }`}
                  >
                    {isAvail ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>متوفر</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-rose-600" />
                        <span>موقوف</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteProduct(p.id)}
                    className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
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
