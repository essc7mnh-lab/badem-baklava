"use client";

import React, { useState, useMemo } from "react";
import {
  Plus,
  Trash2,
  Edit3,
  ShieldCheck,
  DollarSign,
  Users,
  Calendar,
  CheckCircle2,
  Clock,
  Check,
  Loader2,
  Bell,
  Eye,
  Power,
  Copy,
  Ticket,
  Sparkles,
  Activity,
} from "lucide-react";
import { NumericInput } from "./NumericInput";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface CouponItem {
  id: string;
  code: string;
  discount_percent: number;
  one_per_customer?: boolean | null;
  max_uses?: number | null;
  used_count?: number | null;
  min_order_amount?: number | null;
  expires_at?: string | null;
  is_active?: boolean | null;
  is_used?: boolean | null;
  is_broadcast?: boolean | null;
  broadcast_title?: string | null;
  badge_text?: string | null;
}

function formatRiyadhDateInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function formatRiyadhDisplayDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    timeZone: "Asia/Riyadh",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

interface CouponsManagerProps {
  coupons: CouponItem[];
  fetchData: () => Promise<void>;
}

export const CouponsManager: React.FC<CouponsManagerProps> = ({
  coupons,
  fetchData,
}) => {
  const { showToast, confirmAction } = useAdminFeedback();
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [editingCouponIsActive, setEditingCouponIsActive] = useState<boolean>(true);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [newCoupon, setNewCoupon] = useState({
    code: "",
    discount_percent: "",
    one_per_customer: false,
    max_uses: "",
    min_order_amount: "",
    expires_at: "",
    is_broadcast: false,
    broadcast_title: "",
    badge_text: "عرض حصري",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const stats = useMemo(() => {
    const now = new Date();
    let activeCount = 0;
    let vipBroadcastCount = 0;
    let totalUses = 0;

    for (const c of coupons) {
      const isExpired = Boolean(c.expires_at && new Date(c.expires_at) < now);
      const isLimitReached = Boolean(c.max_uses && (c.used_count || 0) >= c.max_uses);
      const isActive = c.is_active !== false && c.is_used !== true && !isExpired && !isLimitReached;
      if (isActive) activeCount++;
      if (c.is_broadcast) vipBroadcastCount++;
      totalUses += Number(c.used_count) || 0;
    }

    return {
      total: coupons.length,
      activeCount,
      vipBroadcastCount,
      totalUses,
    };
  }, [coupons]);

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCoupon.code || !newCoupon.discount_percent) {
      showToast("يرجى إدخال رمز الكوبون ونسبة الخصم", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const expiresDateOnly = newCoupon.expires_at ? newCoupon.expires_at.slice(0, 10) : "";
      const payload = {
        code: newCoupon.code.toUpperCase().trim(),
        discount_percent: parseInt(newCoupon.discount_percent),
        one_per_customer: Boolean(newCoupon.one_per_customer),
        max_uses: newCoupon.max_uses ? parseInt(newCoupon.max_uses) : null,
        min_order_amount: newCoupon.min_order_amount ? parseFloat(newCoupon.min_order_amount) : null,
        expires_at: expiresDateOnly ? new Date(`${expiresDateOnly}T23:59:59+03:00`).toISOString() : null,
        is_active: editingCouponId ? editingCouponIsActive : true,
        is_broadcast: Boolean(newCoupon.is_broadcast),
        broadcast_title: newCoupon.is_broadcast
          ? (newCoupon.broadcast_title || "هدية خاصة من بادَم لعملائنا الكرام")
              .replace(/\u2728/g, "")
              .trim()
          : null,
        badge_text: newCoupon.is_broadcast
          ? (newCoupon.badge_text || "عرض خاص").replace(/\u2728/g, "").trim()
          : null,
      };

      if (editingCouponId) {
        const res = await fetch("/api/admin/coupons", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingCouponId, payload }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");
        showToast("تم تحديث شروط الكوبون والإشعار بنجاح! ✏️", "success");
      } else {
        const res = await fetch("/api/admin/coupons", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "خطأ أثناء الحفظ");
        showToast("تم تفعيل الكوبون وبثه في الإشعارات بنجاح! 🏷️", "success");
      }

      setEditingCouponId(null);
      setEditingCouponIsActive(true);
      setNewCoupon({
        code: "",
        discount_percent: "",
        one_per_customer: false,
        max_uses: "",
        min_order_amount: "",
        expires_at: "",
        is_broadcast: false,
        broadcast_title: "",
        badge_text: "عرض حصري",
      });
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "خطأ أثناء الحفظ";
      showToast("تعذر حفظ الكوبون: " + message, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const startEditCoupon = (c: CouponItem) => {
    setEditingCouponId(c.id);
    setEditingCouponIsActive(c.is_active !== false);
    setNewCoupon({
      code: c.code || "",
      discount_percent: String(c.discount_percent ?? ""),
      one_per_customer: Boolean(c.one_per_customer),
      max_uses: c.max_uses ? String(c.max_uses) : "",
      min_order_amount: c.min_order_amount ? String(c.min_order_amount) : "",
      expires_at: formatRiyadhDateInput(c.expires_at),
      is_broadcast: Boolean(c.is_broadcast),
      broadcast_title: c.broadcast_title || "",
      badge_text: c.badge_text || "عرض حصري",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleToggleActive = async (c: CouponItem) => {
    const nextActive = c.is_active === false;
    setTogglingCouponId(c.id);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, payload: { is_active: nextActive } }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تغيير حالة الكوبون");
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "تعذر تغيير حالة الكوبون";
      showToast("خطأ: " + message, "error");
    } finally {
      setTogglingCouponId(null);
    }
  };

  const handleDeleteCoupon = async (id: string) => {
    const confirmed = await confirmAction({
      title: "حذف الكوبون نهائياً",
      message: "هل أنت متأكد من حذف هذا الكوبون نهائياً؟",
      confirmText: "حذف الكوبون",
      variant: "danger",
    });
    if (confirmed) {
      try {
        const res = await fetch(`/api/admin/coupons?id=${encodeURIComponent(id)}`, {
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

  const handleCopyCode = (c: CouponItem) => {
    void navigator.clipboard?.writeText(c.code);
    setCopiedCodeId(c.id);
    setTimeout(() => setCopiedCodeId((curr) => (curr === c.id ? null : curr)), 1800);
  };

  return (
    <div className="space-y-5 select-none">
      {/* 📊 1. شريط المؤشرات الرقمي العلوي (Mini-KPI Strip) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#4A0E17]/40 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي الكوبونات</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17] shrink-0">
              <Ticket className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-stone-900 font-mono tabular-nums tracking-tight">
            {stats.total} <span className="text-xs font-bold font-sans text-stone-500">كود</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#4A0E17]/80 to-[#4A0E17]/15" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-emerald-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">الكوبونات النشطة</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-200/60 flex items-center justify-center text-emerald-700 shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-800 font-mono tabular-nums tracking-tight">
            {stats.activeCount} <span className="text-xs font-bold font-sans text-stone-500">نشط</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#C59B27]/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">كوبونات بث VIP</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-200/60 flex items-center justify-center text-[#C59B27] shrink-0">
              <Bell className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-amber-800 font-mono tabular-nums tracking-tight">
            {stats.vipBroadcastCount} <span className="text-xs font-bold font-sans text-stone-500">VIP</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#C59B27] to-amber-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-purple-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي الاستخدامات</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-200/60 flex items-center justify-center text-purple-700 shrink-0">
              <Activity className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-[#4A0E17] font-mono tabular-nums tracking-tight">
            {stats.totalUses} <span className="text-xs font-bold font-sans text-stone-500">مرة</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-purple-500/80 to-purple-100" />
        </div>
      </div>

      {/* 📝 2. نموذج إنشاء / تعديل الكوبون بترويسة عنابية متدرجة */}
      <form
        onSubmit={handleSaveCoupon}
        className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden"
      >
        <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 flex items-center justify-center text-[#E5C058] shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                {editingCouponId ? "تعديل بيانات وشروط الكوبون" : "إنشاء كود خصم ذكي وبثه للعملاء"}
              </h3>
              <p className="text-[10.5px] text-[#E5C058]/90 font-bold">
                حدد رمز الكوبون ونسبة الخصم مع القيود الأمنية وبث جرس الإشعارات
              </p>
            </div>
          </div>

          {editingCouponId && (
            <button
              type="button"
              onClick={() => {
                setEditingCouponId(null);
                setEditingCouponIsActive(true);
                setNewCoupon({
                  code: "",
                  discount_percent: "",
                  one_per_customer: false,
                  max_uses: "",
                  min_order_amount: "",
                  expires_at: "",
                  is_broadcast: false,
                  broadcast_title: "",
                  badge_text: "عرض حصري",
                });
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs text-white font-bold cursor-pointer transition"
            >
              إلغاء التعديل ✕
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* الكود والنسبة */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="block font-bold text-stone-700 mb-1">رمز الكوبون (الكود) *:</label>
              <input
                type="text"
                required
                dir="ltr"
                placeholder="مثال: BADEM15 أو ROYAL20"
                value={newCoupon.code}
                onChange={(e) =>
                  setNewCoupon({
                    ...newCoupon,
                    code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
                  })
                }
                className="w-full bg-[#FAF5ED]/70 border border-stone-200 rounded-xl px-3 py-2.5 uppercase font-mono font-bold text-right focus:outline-hidden focus:border-[#4A0E17] focus:ring-2 focus:ring-[#4A0E17]/15 transition"
              />
              <p className="mt-1 text-[10.5px] font-bold text-stone-500">
                حروف إنجليزية وأرقام فقط (مثال: BADEM15 أو VIP-2026) — بدون علامة # أو مسافات
              </p>
            </div>
            <div>
              <label className="block font-bold text-stone-700 mb-1">نسبة الخصم (%) *:</label>
              <NumericInput
                allowDecimal={false}
                min={1}
                max={100}
                suffix="%"
                showSteppers
                required
                placeholder="15"
                value={newCoupon.discount_percent}
                onChange={(val) => setNewCoupon({ ...newCoupon, discount_percent: val })}
                ariaLabel="نسبة الخصم"
              />
            </div>
          </div>

          {/* 🌟 قسم بث التنبيه الملكي لجرس الإشعارات */}
          <div className="bg-gradient-to-br from-[#4A0E17]/5 via-[#C59B27]/10 to-transparent p-4 rounded-2xl border border-[#C59B27]/35 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#4A0E17] text-[#E5C058] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-[#4A0E17] block">
                    بث الإشعار الترويجي في جرس المتجر (VIP Broadcast)
                  </span>
                  <span className="text-[10.5px] text-stone-500">
                    يظهر كقسيمة ملكية حصرية لعملاء بادَم المسجلين قبل إطلاق العرض.
                  </span>
                </div>
              </div>

              <input
                type="checkbox"
                checked={newCoupon.is_broadcast}
                onChange={(e) => setNewCoupon({ ...newCoupon, is_broadcast: e.target.checked })}
                className="w-5 h-5 accent-[#4A0E17] rounded-md cursor-pointer shrink-0"
              />
            </div>

            {newCoupon.is_broadcast && (
              <div className="space-y-3 pt-3 border-t border-[#C59B27]/25 animate-in fade-in duration-200">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold mb-1 text-stone-700">عنوان القسيمة الترويجية:</label>
                    <input
                      type="text"
                      placeholder="مثال: هدية ضيافة نهاية الأسبوع من بادَم"
                      value={newCoupon.broadcast_title}
                      onChange={(e) => setNewCoupon({ ...newCoupon, broadcast_title: e.target.value })}
                      className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1 text-stone-700">شارة العرض (Badge):</label>
                    <input
                      type="text"
                      placeholder="مثال: عرض نهاية الأسبوع"
                      value={newCoupon.badge_text}
                      onChange={(e) => setNewCoupon({ ...newCoupon, badge_text: e.target.value })}
                      className="w-full bg-white border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                    />
                  </div>
                </div>

                {/* 👑 معاينة حية لشكل القسيمة */}
                <div className="pt-1">
                  <span className="text-[10px] text-stone-500 font-bold mb-1.5 flex items-center gap-1">
                    <Eye className="w-3 h-3 text-[#C59B27]" />
                    <span>معاينة حية لشكل القسيمة الملكية في هاتف العميل:</span>
                  </span>

                  <div className="bg-gradient-to-br from-[#4A0E17] via-[#36070E] to-[#220308] text-white p-4 rounded-2xl border border-[#C59B27]/40 shadow-lg space-y-2.5 max-w-sm">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="text-[9px] bg-[#E5C058]/20 text-[#E5C058] border border-[#E5C058]/30 px-2 py-0.5 rounded-full font-bold">
                        {newCoupon.badge_text || "عرض حصري"}
                      </span>
                      <span className="text-[10px] text-stone-300 font-mono tracking-wider font-bold">
                        BADEM VIP
                      </span>
                    </div>

                    <div>
                      <h5 className="text-xs font-black text-white">
                        {newCoupon.broadcast_title || "هدية خاصة من بادَم لعملائنا الكرام"}
                      </h5>
                      <p className="text-[11px] text-[#E5C058] font-bold mt-0.5">
                        خصم {newCoupon.discount_percent || "0"}% على تشكيلة الحلويات الفاخرة
                      </p>
                    </div>

                    <div className="flex items-center justify-between bg-black/30 p-2 rounded-xl border border-white/10 text-xs">
                      <span className="font-mono font-black tracking-widest text-[#FAF5ED] uppercase">
                        {newCoupon.code || "CODE"}
                      </span>
                      <span className="text-[9px] bg-[#C59B27] text-[#4A0E17] font-black px-2 py-1 rounded-lg">
                        نسخ وتطبيق في السلة
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* الشروط والقيود */}
          <div className="bg-[#FAF5ED]/80 p-4 rounded-2xl border border-stone-200/80 space-y-4">
            <span className="flex items-center gap-1.5 text-xs font-black text-[#4A0E17]">
              <ShieldCheck className="w-4 h-4 text-[#C59B27]" />
              <span>شروط الاستخدام والقيود الأمنية (اختياري):</span>
            </span>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="flex items-center gap-1 font-bold mb-1 text-stone-700">
                  <DollarSign className="w-3.5 h-3.5 text-[#4A0E17]" />
                  <span>الحد الأدنى لقيمة السلة (ر.س):</span>
                </label>
                <NumericInput
                  allowDecimal
                  min={0}
                  suffix="ر.س"
                  placeholder="مثال: 100"
                  value={newCoupon.min_order_amount}
                  onChange={(val) => setNewCoupon({ ...newCoupon, min_order_amount: val })}
                  className="bg-white"
                  ariaLabel="الحد الأدنى لقيمة السلة"
                />
              </div>

              <div>
                <label className="flex items-center gap-1 font-bold mb-1 text-stone-700">
                  <Users className="w-3.5 h-3.5 text-[#4A0E17]" />
                  <span>العدد الإجمالي المسموح به:</span>
                </label>
                <NumericInput
                  allowDecimal={false}
                  min={1}
                  showSteppers
                  placeholder="مثال: 50"
                  value={newCoupon.max_uses}
                  onChange={(val) => setNewCoupon({ ...newCoupon, max_uses: val })}
                  className="bg-white"
                  ariaLabel="العدد الإجمالي المسموح به"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 font-bold mb-1 text-stone-700">
                  <Calendar className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>تاريخ انتهاء الكوبون (توقيت الرياض):</span>
                </label>
                <input
                  type="date"
                  value={newCoupon.expires_at ? newCoupon.expires_at.slice(0, 10) : ""}
                  onChange={(e) => {
                    setNewCoupon({ ...newCoupon, expires_at: e.target.value });
                  }}
                  className="w-full bg-white border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-stone-800 focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-stone-200/70 gap-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-stone-800 block">
                    تقييد الاستخدام لمرة واحدة فقط لكل رقم جوال
                  </span>
                  <span className="text-[10.5px] text-stone-500">
                    يفحص سجل الطلبات برقم العميل لمنع استغلال الخصم أكثر من مرة.
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={newCoupon.one_per_customer || false}
                onChange={(e) => setNewCoupon({ ...newCoupon, one_per_customer: e.target.checked })}
                className="w-5 h-5 accent-[#4A0E17] rounded-md cursor-pointer shrink-0"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`px-6 py-2.5 text-white rounded-xl text-xs font-black shadow cursor-pointer flex items-center gap-2 transition disabled:opacity-50 ${
                editingCouponId
                  ? "bg-amber-700 hover:bg-amber-800"
                  : "bg-[#4A0E17] hover:bg-[#36070E]"
              }`}
            >
              {isSubmitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : editingCouponId ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#E5C058]" />
              )}
              <span>{editingCouponId ? "حفظ تعديلات الكوبون" : "تفعيل الكوبون وبث الإشعار"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* 🎟️ 3. بطاقات الكوبونات بشكل قسائم رقمية هندسية */}
      {coupons.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Ticket className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لا توجد كوبونات مضافة حالياً.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {coupons.map((c) => {
            const isExpired = Boolean(c.expires_at && new Date(c.expires_at) < new Date());
            const isLimitReached = Boolean(c.max_uses && (c.used_count || 0) >= c.max_uses);
            const isActive = c.is_active !== false;
            const isUsed = c.is_used === true;
            const isInactiveOrExhausted = !isActive || isUsed || isExpired || isLimitReached;
            const usedCount = Number(c.used_count) || 0;
            const maxUses = c.max_uses ? Number(c.max_uses) : null;
            const usagePercent = maxUses ? Math.min(100, Math.round((usedCount / maxUses) * 100)) : 0;

            return (
              <article
                key={c.id}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col transition hover:shadow-md ${
                  isInactiveOrExhausted
                    ? "border-stone-200/90 opacity-85"
                    : c.is_broadcast
                    ? "border-[#C59B27]/60 hover:border-[#C59B27]"
                    : "border-stone-200/90 hover:border-[#4A0E17]/40"
                }`}
              >
                {/* ترويسة القسيمة الرقمية */}
                <div
                  className={`px-4 py-3.5 border-b flex items-center justify-between gap-2 ${
                    !isInactiveOrExhausted
                      ? "bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white border-[#C59B27]/40"
                      : "bg-stone-100 text-stone-700 border-stone-200"
                  }`}
                >
                  <div className="min-w-0">
                    <span
                      className={`text-[9.5px] font-bold block ${
                        !isInactiveOrExhausted ? "text-[#E5C058]/90" : "text-stone-400"
                      }`}
                    >
                      {c.is_broadcast ? "قسيمة بث VIP" : "كود خصم رقمي"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(c)}
                      title="نسخ كود الكوبون"
                      className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-base font-black tracking-wider cursor-pointer hover:opacity-85 transition"
                    >
                      <span dir="ltr">{c.code}</span>
                      {copiedCodeId === c.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Copy
                          className={`w-3.5 h-3.5 shrink-0 ${
                            !isInactiveOrExhausted ? "text-[#E5C058]" : "text-stone-400"
                          }`}
                        />
                      )}
                    </button>
                  </div>

                  <div
                    className={`px-3 py-1.5 rounded-xl font-mono font-black text-base tabular-nums shrink-0 border ${
                      !isInactiveOrExhausted
                        ? "bg-[#E5C058] text-[#32060B] border-[#E5C058]"
                        : "bg-white text-stone-600 border-stone-300"
                    }`}
                  >
                    -{c.discount_percent}%
                  </div>
                </div>

                {/* جسم القسيمة وشريط التقدم والشارات */}
                <div className="p-4 flex-1 space-y-3">
                  {/* شارات الحالة */}
                  <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-black">
                    <span
                      className={`px-2.5 py-0.5 rounded-full border ${
                        isActive && !isInactiveOrExhausted
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-stone-100 text-stone-600 border-stone-300"
                      }`}
                    >
                      {isActive ? "مفعّل" : "موقوف"}
                    </span>

                    {c.is_broadcast && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-amber-50 text-amber-900 border-amber-200">
                        <Bell className="w-2.5 h-2.5 text-[#C59B27]" />
                        <span>بث VIP</span>
                      </span>
                    )}

                    {c.one_per_customer && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border bg-blue-50 text-blue-800 border-blue-200">
                        <ShieldCheck className="w-2.5 h-2.5" />
                        <span>مرة للعميل</span>
                      </span>
                    )}

                    {isUsed && (
                      <span className="px-2.5 py-0.5 rounded-full border bg-rose-100 text-rose-800 border-rose-200">
                        مستنفد
                      </span>
                    )}
                    {isExpired && (
                      <span className="px-2.5 py-0.5 rounded-full border bg-rose-50 text-rose-700 border-rose-200">
                        منتهي
                      </span>
                    )}
                    {isLimitReached && !isUsed && (
                      <span className="px-2.5 py-0.5 rounded-full border bg-amber-100 text-amber-900 border-amber-200">
                        بلغ الحد الأقصى
                      </span>
                    )}
                  </div>

                  {/* شريط تقدم الاستخدامات */}
                  <div className="bg-[#FAF5ED]/80 p-3 rounded-xl border border-stone-200/70 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-stone-500 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#4A0E17]" />
                        <span>الاستخدامات:</span>
                      </span>
                      <span className="font-mono font-black tabular-nums text-[#4A0E17]">
                        {maxUses ? `${usedCount} / ${maxUses}` : `${usedCount} (مفتوح)`}
                      </span>
                    </div>
                    {maxUses && (
                      <div className="h-1.5 w-full rounded-full bg-stone-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            usagePercent >= 100
                              ? "bg-rose-500"
                              : usagePercent >= 75
                              ? "bg-amber-500"
                              : "bg-gradient-to-l from-[#4A0E17] to-[#C59B27]"
                          }`}
                          style={{ width: `${usagePercent}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* الشروط التفصيلية */}
                  <div className="space-y-1.5 text-[11px] font-bold text-stone-600">
                    {c.min_order_amount ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-stone-400">
                          <DollarSign className="w-3.5 h-3.5 text-[#C59B27]" />
                          <span>الحد الأدنى للسلة:</span>
                        </span>
                        <span className="font-mono tabular-nums text-stone-800">
                          {Number(c.min_order_amount).toFixed(2)} ر.س
                        </span>
                      </div>
                    ) : null}

                    {c.expires_at ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-stone-400">
                          <Clock className="w-3.5 h-3.5 text-[#C59B27]" />
                          <span>{isExpired ? "انتهى في:" : "ينتهي في:"}</span>
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            isExpired ? "text-rose-600 font-black" : "text-stone-800"
                          }`}
                        >
                          {formatRiyadhDisplayDate(c.expires_at)}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-stone-400">
                          <Sparkles className="w-3.5 h-3.5 text-[#C59B27]" />
                          <span>الصلاحية:</span>
                        </span>
                        <span className="text-stone-500">مفتوحة (بدون تاريخ انتهاء)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(c)}
                    disabled={togglingCouponId === c.id}
                    className={`h-9 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95 border disabled:opacity-50 ${
                      isActive
                        ? "bg-emerald-50 hover:bg-rose-50 text-emerald-800 hover:text-rose-700 border-emerald-200 hover:border-rose-200"
                        : "bg-white hover:bg-emerald-50 text-stone-600 hover:text-emerald-800 border-stone-200 hover:border-emerald-200"
                    }`}
                  >
                    {togglingCouponId === c.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Power className="w-3.5 h-3.5" />
                    )}
                    <span>{isActive ? "إيقاف" : "تفعيل"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditCoupon(c)}
                    className="h-9 bg-white hover:bg-amber-50 text-stone-700 hover:text-amber-800 border border-stone-200 hover:border-amber-300 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition cursor-pointer active:scale-95"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>تعديل</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteCoupon(c.id)}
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
