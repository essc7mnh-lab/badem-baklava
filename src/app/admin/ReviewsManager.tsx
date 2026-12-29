"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Trash2,
  Star,
  MessageSquare,
  ShieldAlert,
  RefreshCw,
  CheckCircle,
  Edit3,
  X,
  Save,
  Phone,
  Search,
  AlertCircle,
  Eye,
  EyeOff,
  MessageCircle,
  ChevronRight,
  ChevronLeft,
  Calendar,
} from "lucide-react";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface Review {
  id: string;
  customer_name: string;
  customer_phone?: string;
  phone?: string;
  rating: number;
  comment: string;
  created_at?: string;
  is_approved?: boolean;
}

const REVIEWS_PAGE_SIZE = 20;

function formatRiyadhReviewDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const datePart = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    timeZone: "Asia/Riyadh",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("ar-SA", {
    timeZone: "Asia/Riyadh",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(d)
    .replace("ص", "ص")
    .replace("م", "م");
  return `${datePart} • ${timePart}`;
}

export const ReviewsManager: React.FC = () => {
  const { confirmAction } = useAdminFeedback();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [totalAllReviews, setTotalAllReviews] = useState(0);
  const [averageRating, setAverageRating] = useState("5.0");
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // أدوات البحث والفلترة
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedRatingFilter, setSelectedRatingFilter] = useState<number | "all">("all");
  const [approvalFilter, setApprovalFilter] = useState<"all" | "approved" | "pending">("all");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // حالات نافذة التعديل
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [editComment, setEditComment] = useState("");
  const [editRating, setEditRating] = useState(5);
  const [savingEdit, setSavingEdit] = useState(false);

  const showNotice = (text: string, isError = false) => {
    setFeedbackMessage({ text, isError });
    setTimeout(() => setFeedbackMessage(null), 4000);
  };

  // 1. جلب وتحديث التعليقات عبر API الإدارة المحمي مع Pagination
  const fetchReviews = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(REVIEWS_PAGE_SIZE),
        rating: String(selectedRatingFilter),
        approval: approvalFilter,
        search: debouncedSearch,
      });
      const res = await fetch(`/api/admin/reviews?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load reviews");
      const data = await res.json();
      if (Array.isArray(data.reviews)) setReviews(data.reviews);
      setTotalFiltered(Number(data.total) || 0);
      setTotalAllReviews(Number(data.totalAllReviews) || 0);
      setTotalPages(Math.max(1, Number(data.totalPages) || 1));
      if (data.averageRating) setAverageRating(String(data.averageRating));
    } catch (err) {
      console.error("Error fetching reviews:", err);
      showNotice("تعذر تحميل التعليقات من قاعدة البيانات", true);
    } finally {
      setLoading(false);
    }
  }, [page, selectedRatingFilter, approvalFilter, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchReviews();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchReviews]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEditingReview(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const pageStats = useMemo(() => {
    let approved = 0;
    let pending = 0;
    for (const r of reviews) {
      if (r.is_approved ?? true) approved++;
      else pending++;
    }
    return { approved, pending };
  }, [reviews]);

  // تبديل حالة اعتماد التقييم ونشره في المتجر فورياً
  const handleToggleApproval = async (review: Review) => {
    const newStatus = !(review.is_approved ?? true);

    setReviews((prev) =>
      prev.map((r) => (r.id === review.id ? { ...r, is_approved: newStatus } : r))
    );

    try {
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: review.id, is_approved: newStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التحديث");
      showNotice(newStatus ? "تم اعتماد التقييم وظهوره في المتجر 🟢" : "تم إخفاء التقييم من المتجر 🔴");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "فشل التحديث";
      showNotice("تعذر تحديث حالة التقييم: " + errorMsg, true);
      void fetchReviews();
    }
  };

  const handleDeleteReview = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف التقييم نهائياً",
      message: "هل أنت متأكد من حذف هذا التعليق نهائياً؟",
      confirmText: "حذف التقييم",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/admin/reviews?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل الحذف");
      setReviews((prev) => prev.filter((r) => r.id !== id));
      showNotice("تم حذف التعليق بنجاح ✅");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "فشل الحذف";
      showNotice("تعذر حذف التعليق: " + errorMsg, true);
    }
  };

  const handleOpenEdit = (rev: Review) => {
    setEditingReview(rev);
    setEditComment(rev.comment || "");
    setEditRating(Number(rev.rating) || 5);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReview || !editComment.trim()) return;

    setSavingEdit(true);
    try {
      const res = await fetch("/api/admin/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingReview.id,
          comment: editComment.trim(),
          rating: editRating,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التعديل");

      setReviews((prev) =>
        prev.map((r) =>
          r.id === editingReview.id
            ? { ...r, comment: editComment.trim(), rating: editRating }
            : r
        )
      );

      setEditingReview(null);
      showNotice("تم تحديث التعليق بنجاح ✅");
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : "فشل التعديل";
      showNotice("تعذر حفظ التعديل: " + errorMsg, true);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenWhatsApp = (rev: Review) => {
    const rawPhone = rev.customer_phone || rev.phone;
    if (!rawPhone) return;

    const cleanPhone = rawPhone.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("05")
      ? `966${cleanPhone.slice(1)}`
      : cleanPhone.startsWith("5")
      ? `966${cleanPhone}`
      : cleanPhone;

    const message = `مرحباً أستاذ ${rev.customer_name || ""}، نشكرك لتقييمك متجر بادَم للبقلاوة الفاخرة  نسعد دائماً برأيك ونتطلع لخدمتك بأعلى معايير الضيافة الملكية.`;
    window.open(
      `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const filteredReviews = reviews;

  return (
    <div className="space-y-5 select-none relative">
      {/* 📊 1. شريط المؤشرات الرقمي العلوي (Mini-KPI Strip) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#4A0E17]/40 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي التقييمات</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17] shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-stone-900 font-mono tabular-nums tracking-tight">
            {totalAllReviews} <span className="text-xs font-bold font-sans text-stone-500">تقييم</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#4A0E17]/80 to-[#4A0E17]/15" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-emerald-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">المنشورة (الصفحة)</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-200/60 flex items-center justify-center text-emerald-700 shrink-0">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-800 font-mono tabular-nums tracking-tight">
            {pageStats.approved} <span className="text-xs font-bold font-sans text-stone-500">ظاهر</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-amber-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">مخفية / مراجعة</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-200/60 flex items-center justify-center text-amber-700 shrink-0">
              <EyeOff className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-amber-800 font-mono tabular-nums tracking-tight">
            {pageStats.pending} <span className="text-xs font-bold font-sans text-stone-500">مخفي</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-amber-500/80 to-amber-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#C59B27]/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">متوسط التقييم</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17] flex items-center justify-center text-[#E5C058] shrink-0">
              <Star className="w-4 h-4 fill-[#E5C058]" />
            </div>
          </div>
          <div className="text-xl font-black text-[#4A0E17] font-mono tabular-nums tracking-tight">
            {averageRating} <span className="text-xs font-bold font-sans text-stone-500">/ 5</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#E5C058] to-amber-100" />
        </div>
      </div>

      {/* شريط الإشعارات اللحظية */}
      {feedbackMessage && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 animate-in fade-in duration-200 ${
            feedbackMessage.isError
              ? "bg-rose-50 border border-rose-200 text-rose-800"
              : "bg-emerald-50 border border-emerald-200 text-emerald-800"
          }`}
        >
          {feedbackMessage.isError ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          )}
          <span>{feedbackMessage.text}</span>
        </div>
      )}

      {/* 🔍 2. شريط البحث والفلترة الموحّد */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200/80 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم العميل، رقم الهاتف، أو نص الرأي..."
              className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl pr-10 pl-12 py-2.5 text-xs font-bold text-stone-800 placeholder:text-stone-400 focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
            />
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
            onClick={() => void fetchReviews()}
            disabled={loading}
            className="px-4 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-black shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#E5C058] ${loading ? "animate-spin" : ""}`} />
            <span>تحديث ({totalFiltered})</span>
          </button>
        </div>

        {/* فلاتر الاعتماد والنجوم */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-stone-400">الحالة:</span>
            {[
              { id: "all" as const, label: "الكل" },
              { id: "approved" as const, label: "المنشورة" },
              { id: "pending" as const, label: "المخفية / مراجعة" },
            ].map((tab) => {
              const isActive = approvalFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setApprovalFilter(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-black transition cursor-pointer border ${
                    isActive
                      ? "bg-[#4A0E17] text-white border-[#4A0E17] shadow-xs"
                      : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40 hover:text-[#4A0E17]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-stone-400">النجوم:</span>
            <button
              type="button"
              onClick={() => {
                setSelectedRatingFilter("all");
                setPage(1);
              }}
              className={`px-2.5 py-1.5 rounded-full text-[11px] font-black transition cursor-pointer border ${
                selectedRatingFilter === "all"
                  ? "bg-[#4A0E17] text-[#E5C058] border-[#4A0E17] shadow-xs"
                  : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40"
              }`}
            >
              الكل
            </button>
            {[5, 4, 3, 2, 1].map((stars) => {
              const isActive = selectedRatingFilter === stars;
              return (
                <button
                  key={stars}
                  type="button"
                  onClick={() => {
                    setSelectedRatingFilter(stars);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1.5 rounded-full text-[11px] font-mono font-black transition cursor-pointer inline-flex items-center gap-0.5 border ${
                    isActive
                      ? "bg-[#4A0E17] text-[#E5C058] border-[#4A0E17] shadow-xs"
                      : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40"
                  }`}
                >
                  <span>{stars}</span>
                  <Star className="w-3 h-3 text-[#E5C058] fill-[#E5C058]" />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ⭐ 3. بطاقات التقييمات الرقمية الهندسية */}
      {loading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs flex flex-col items-center justify-center gap-2">
          <RefreshCw className="w-6 h-6 animate-spin text-[#4A0E17]" />
          <span className="text-xs font-bold text-stone-600">جاري تحميل التعليقات...</span>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <ShieldAlert className="w-10 h-10 mx-auto text-stone-300 stroke-[1.5]" />
          <p className="font-bold text-sm text-stone-700">لا توجد نتائج مطابقة لبحثك.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredReviews.map((rev) => {
              const isApproved = rev.is_approved ?? true;
              const rawPhone = rev.customer_phone || rev.phone;
              const hasPhone = Boolean(rawPhone);
              const ratingNum = Math.min(5, Math.max(1, Number(rev.rating) || 5));

              return (
                <article
                  key={rev.id}
                  className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col transition hover:shadow-md ${
                    isApproved
                      ? "border-stone-200/90 hover:border-[#C59B27]/60"
                      : "border-amber-300 bg-amber-50/15"
                  }`}
                >
                  {/* ترويسة التقييم */}
                  <div className="px-4 py-3.5 bg-[#FAF5ED]/75 border-b border-stone-200/70 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#4A0E17] text-[#E5C058] flex items-center justify-center font-black text-xs shrink-0">
                        {(rev.customer_name || "ع")[0]}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-black text-stone-900 truncate">
                          {rev.customer_name}
                        </h4>
                        <div className="flex items-center gap-0.5 mt-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3 h-3 ${
                                i < ratingNum
                                  ? "text-[#E5C058] fill-[#E5C058]"
                                  : "text-stone-300"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-black px-2.5 py-0.5 rounded-full border shrink-0 ${
                        isApproved
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-amber-100 text-amber-900 border-amber-300"
                      }`}
                    >
                      {isApproved ? "منشور" : "مخفي"}
                    </span>
                  </div>

                  {/* جسم التعليق */}
                  <div className="p-4 flex-1 space-y-3">
                    <p className="text-xs text-stone-700 leading-relaxed bg-[#FAF5ED]/60 p-3 rounded-xl border border-stone-200/70 font-medium">
                      {rev.comment}
                    </p>

                    <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] text-stone-500 font-bold">
                      {hasPhone && (
                        <span
                          dir="ltr"
                          className="inline-flex items-center gap-1 bg-white text-stone-700 px-2 py-0.5 rounded-lg border border-stone-200 font-mono tabular-nums"
                        >
                          <Phone className="w-3 h-3 text-[#C59B27]" />
                          <span>{rawPhone}</span>
                        </span>
                      )}
                      {rev.created_at && (
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums text-stone-400">
                          <Calendar className="w-3 h-3 text-[#C59B27]" />
                          <span>{formatRiyadhReviewDate(rev.created_at)}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                  <div
                    className={`px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid gap-1.5 ${
                      hasPhone ? "grid-cols-4" : "grid-cols-3"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleApproval(rev)}
                      className={`h-9 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 border ${
                        isApproved
                          ? "bg-white hover:bg-stone-100 text-stone-700 border-stone-200"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600"
                      }`}
                      title={isApproved ? "إخفاء التقييم من المتجر" : "اعتماد ونشر التقييم"}
                    >
                      {isApproved ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isApproved ? "إخفاء" : "اعتماد"}</span>
                    </button>

                    {hasPhone && (
                      <button
                        type="button"
                        onClick={() => handleOpenWhatsApp(rev)}
                        className="h-9 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                        title="مراسلة العميل بالواتساب"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="hidden sm:inline">واتساب</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(rev)}
                      className="h-9 bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200 hover:border-amber-300 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                      title="تعديل التعليق"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
                      <span className="hidden sm:inline">تعديل</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteReview(rev.id)}
                      className="h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                      title="حذف التعليق"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">حذف</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center justify-between text-xs font-bold">
              <span className="text-stone-500">
                صفحة <strong className="text-[#4A0E17] font-mono tabular-nums">{page}</strong> من{" "}
                <strong className="text-[#4A0E17] font-mono tabular-nums">{totalPages}</strong> (إجمالي{" "}
                <strong className="font-mono tabular-nums">{totalFiltered}</strong> تقييم)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-xl bg-[#FAF5ED] border border-stone-200 text-[#4A0E17] hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                  <span>السابق</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-xl bg-[#4A0E17] text-white hover:bg-[#36070E] disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition"
                >
                  <span>التالي</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* نافذة Modal لتعديل التعليق */}
      {editingReview && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setEditingReview(null)}
        >
          <div
            className="bg-[#FAF5ED] w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-[#C59B27]/40 relative text-[#2D2321] animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Edit3 className="w-4 h-4 text-[#E5C058] shrink-0" />
                <h4 className="text-sm font-black text-white truncate">
                  تعديل تعليق: {editingReview.customer_name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-stone-700">تقييم النجوم:</label>
                <div className="flex gap-1.5 bg-white p-3 rounded-xl border border-stone-200">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setEditRating(star)}
                      className="cursor-pointer hover:scale-110 transition"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          star <= editRating ? "text-[#E5C058] fill-[#E5C058]" : "text-stone-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-stone-700">نص التعليق:</label>
                <textarea
                  rows={4}
                  required
                  value={editComment}
                  onChange={(e) => setEditComment(e.target.value)}
                  className="w-full bg-white border border-stone-200 rounded-xl p-3 text-xs focus:outline-hidden focus:border-[#4A0E17] font-medium"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-200/80">
                <button
                  type="button"
                  onClick={() => setEditingReview(null)}
                  className="px-4 py-2 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-[#4A0E17] hover:bg-[#36070E] text-white text-xs font-black transition cursor-pointer flex items-center gap-1.5 shadow-md disabled:opacity-50"
                >
                  {savingEdit ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5 text-[#E5C058]" />
                  )}
                  <span>حفظ التعديلات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
