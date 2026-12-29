"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Users,
  Crown,
  Star,
  Phone,
  MessageCircle,
  Search,
  Download,
  DollarSign,
  MapPin,
  Calendar,
  ArrowUpDown,
  ChevronRight,
  ChevronLeft,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import { formatCurrency } from "@/lib/orderPricing";
import { sanitizeExcelCell } from "@/lib/excelExport";
import { useAdminFeedback } from "./AdminFeedbackProvider";

export interface AggregatedCustomer {
  phone: string;
  name: string;
  ordersCount: number;
  totalSpent: number;
  lastOrderDate: string;
  cities: string[];
  tier: "vip" | "loyal" | "new";
}

const CUSTOMERS_PAGE_SIZE = 25;

function formatRiyadhDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    timeZone: "Asia/Riyadh",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

export const CustomersManager: React.FC = () => {
  const { showToast } = useAdminFeedback();
  const [customers, setCustomers] = useState<AggregatedCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [stats, setStats] = useState({ total: 0, vip: 0, loyal: 0, avgSpend: 0 });

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedTier, setSelectedTier] = useState<"all" | "vip" | "loyal" | "new">("all");
  const [sortBy, setSortBy] = useState<"spent" | "orders" | "recent">("spent");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(CUSTOMERS_PAGE_SIZE),
        tier: selectedTier,
        sortBy,
        search: debouncedSearch,
      });
      const res = await fetch(`/api/admin/customers?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setCustomers(Array.isArray(data.customers) ? data.customers : []);
      setTotalFiltered(Number(data.total) || 0);
      setTotalPages(Math.max(1, Number(data.totalPages) || 1));
      if (data.stats) setStats(data.stats);
    } catch (err) {
      console.error("Failed to fetch customers:", err);
    } finally {
      setLoading(false);
    }
  }, [page, selectedTier, sortBy, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchCustomers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  const customersList = customers;
  const filteredCustomers = customers;

  // فتح واتساب بمحتوى تسويقي راقٍ
  const handleOpenWhatsApp = (customer: AggregatedCustomer) => {
    const cleanPhone = customer.phone.replace(/[^0-9]/g, "");
    const intlPhone = cleanPhone.startsWith("05")
      ? "966" + cleanPhone.slice(1)
      : cleanPhone.startsWith("5")
      ? "966" + cleanPhone
      : cleanPhone;

    const message = `أهلاً بك أستاذ ${customer.name} في متجر بادَم للبقلاوة الفاخرة \nيسعدنا دائماً اختيارك لضيافتك ويسرنا تقديم خدمة حصرية لكم دائماً `;
    window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  // تصدير دليل العملاء إلى ملف Excel
  const exportCustomersToExcel = () => {
    if (customersList.length === 0) {
      showToast("لا يوجد عملاء مسجلون للتصدير.", "info");
      return;
    }

    const rows = customersList
      .map(
        (c) => `
      <tr>
        <td style="text-align: right; font-weight: bold;">${sanitizeExcelCell(c.name)}</td>
        <td style="text-align: center; mso-number-format:'\\@'; font-weight: bold;">${sanitizeExcelCell(c.phone)}</td>
        <td style="text-align: center;">${c.tier === "vip" ? "عميل VIP" : c.tier === "loyal" ? "عميل مخلص" : "عميل جديد"}</td>
        <td style="text-align: center;">${c.ordersCount}</td>
        <td style="text-align: center; font-weight: bold; color: #4A0E17;">${c.totalSpent.toFixed(2)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(c.cities.join(" - "))}</td>
        <td style="text-align: center;">${sanitizeExcelCell(formatRiyadhDate(c.lastOrderDate))}</td>
      </tr>
    `
      )
      .join("");

    const template = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
      <head>
        <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        <style>
          table { border-collapse: collapse; width: 100%; direction: rtl; font-family: Tahoma, Arial, sans-serif; }
          th { background-color: #4A0E17; color: #FFFFFF; font-weight: bold; border: 1px solid #C59B27; padding: 10px; text-align: center; font-size: 12px; }
          td { border: 1px solid #D5D5D5; padding: 8px; font-size: 11px; }
          tr:nth-child(even) { background-color: #FAF5ED; }
        </style>
      </head>
      <body>
        <table>
          <thead>
            <tr>
              <th>اسم العميل</th>
              <th>رقم الجوال</th>
              <th>تصنيف العضوية</th>
              <th>إجمالي الطلبات</th>
              <th>إجمالي المشتريات (ر.س)</th>
              <th>المدن المسجلة</th>
              <th>تاريخ آخر طلب</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([template], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `badem_customers_directory_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 select-none">
      {/* 📊 1. شريط المؤشرات الرقمي العلوي (Mini-KPI Strip) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#4A0E17]/40 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">إجمالي العملاء</span>
            <div className="w-8 h-8 rounded-xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17] shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-stone-900 font-mono tabular-nums tracking-tight">
            {stats.total} <span className="text-xs font-bold font-sans text-stone-500">عميل</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#4A0E17]/80 to-[#4A0E17]/15" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-[#C59B27]/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">عملاء VIP</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-200/60 flex items-center justify-center text-[#C59B27] shrink-0">
              <Crown className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-amber-800 font-mono tabular-nums tracking-tight">
            {stats.vip} <span className="text-xs font-bold font-sans text-stone-500">عميل</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#C59B27] to-amber-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-emerald-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">العملاء الدائمون</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-200/60 flex items-center justify-center text-emerald-700 shrink-0">
              <Star className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-emerald-800 font-mono tabular-nums tracking-tight">
            {stats.loyal} <span className="text-xs font-bold font-sans text-stone-500">عميل</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs space-y-2 hover:border-purple-400/60 transition">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">متوسط صرف العميل (LTV)</span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/10 border border-purple-200/60 flex items-center justify-center text-purple-700 shrink-0">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl font-black text-[#4A0E17] font-mono tabular-nums tracking-tight truncate">
            {formatCurrency(stats.avgSpend)}
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-purple-500/80 to-purple-100" />
        </div>
      </div>

      {/* 🔍 2. شريط البحث والفلترة والترتيب الموحّد */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-stone-200/80 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم، رقم الجوال، أو المدينة..."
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

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 bg-[#FAF5ED]/70 px-3 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-700">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#C59B27] shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as "spent" | "orders" | "recent");
                  setPage(1);
                }}
                className="bg-transparent font-bold focus:outline-hidden cursor-pointer text-xs"
              >
                <option value="spent">الأعلى مشتريات (LTV)</option>
                <option value="orders">الأكثر طلباً</option>
                <option value="recent">الأحدث نشاطاً</option>
              </select>
            </div>

            <button
              type="button"
              onClick={exportCustomersToExcel}
              className="px-4 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-xl text-xs font-black shadow-xs transition flex items-center justify-center gap-1.5 border border-[#C59B27]/40 cursor-pointer active:scale-95 shrink-0"
              title="تصدير بيانات وأرقام العملاء لحملات التسويق"
            >
              <Download className="w-3.5 h-3.5 text-[#E5C058]" />
              <span className="hidden sm:inline">تصدير الدليل</span>
            </button>
          </div>
        </div>

        {/* فلاتر تصنيف العضوية */}
        <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-stone-100">
          <span className="text-[11px] font-bold text-stone-400">تصنيف العميل:</span>
          {[
            { id: "all" as const, label: "الكل", count: stats.total },
            { id: "vip" as const, label: "VIP", count: stats.vip },
            { id: "loyal" as const, label: "دائمون", count: stats.loyal },
            { id: "new" as const, label: "جدد", count: Math.max(0, stats.total - stats.vip - stats.loyal) },
          ].map((tab) => {
            const isActive = selectedTier === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSelectedTier(tab.id);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-black transition inline-flex items-center gap-1.5 cursor-pointer border ${
                  isActive
                    ? "bg-[#4A0E17] text-white border-[#4A0E17] shadow-xs"
                    : "bg-[#FAF5ED]/70 text-stone-600 border-stone-200 hover:border-[#4A0E17]/40 hover:text-[#4A0E17]"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-full ${
                    isActive ? "bg-white/15 text-[#E5C058]" : "bg-white text-stone-500"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 👥 3. شبكة بطاقات العملاء الرقمية الهندسية */}
      {loading ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#4A0E17]" />
          <p className="font-bold text-xs text-stone-600">جاري تحميل دليل العملاء...</p>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-stone-200/80 text-stone-400 shadow-2xs space-y-2">
          <Users className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
          <p className="font-bold text-sm text-stone-700">لم يتم العثور على عملاء مطابقين للبحث المختار.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCustomers.map((cust) => {
            const isVip = cust.tier === "vip";
            const isLoyal = cust.tier === "loyal";

            return (
              <article
                key={cust.phone}
                className={`bg-white rounded-2xl border shadow-2xs overflow-hidden flex flex-col transition hover:shadow-md ${
                  isVip
                    ? "border-[#C59B27]/50 hover:border-[#C59B27]"
                    : "border-stone-200/90 hover:border-[#4A0E17]/40"
                }`}
              >
                {/* ترويسة البطاقة */}
                <div
                  className={`px-4 py-3.5 border-b flex items-center justify-between gap-3 ${
                    isVip
                      ? "bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white border-[#C59B27]/40"
                      : "bg-[#FAF5ED]/75 text-stone-900 border-stone-200/70"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0 ${
                        isVip
                          ? "bg-[#2A0409] text-[#E5C058] border border-[#E5C058]/60"
                          : isLoyal
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-white text-[#4A0E17] border border-stone-200"
                      }`}
                    >
                      {isVip ? <Crown className="w-4 h-4 text-[#E5C058]" /> : cust.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <h4
                        className={`text-sm font-black truncate ${
                          isVip ? "text-white" : "text-stone-900"
                        }`}
                      >
                        {cust.name}
                      </h4>
                      <span
                        dir="ltr"
                        className={`text-xs font-mono font-bold tabular-nums block mt-0.5 ${
                          isVip ? "text-[#E5C058]" : "text-stone-600"
                        }`}
                      >
                        {cust.phone}
                      </span>
                    </div>
                  </div>

                  {isVip ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full bg-[#E5C058]/20 text-[#E5C058] border border-[#E5C058]/40 shrink-0">
                      <Crown className="w-3 h-3" />
                      <span>VIP</span>
                    </span>
                  ) : isLoyal ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                      <Star className="w-3 h-3 text-emerald-600" />
                      <span>دائم</span>
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white text-stone-500 border border-stone-200 shrink-0">
                      جديد
                    </span>
                  )}
                </div>

                {/* شبكة المؤشرات المصغّرة داخل البطاقة */}
                <div className="p-4 flex-1 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-[#FAF5ED]/80 px-3 py-2.5 rounded-xl border border-stone-200/70">
                      <span className="text-[10px] text-stone-500 font-bold flex items-center gap-1">
                        <ShoppingBag className="w-3 h-3 text-[#C59B27]" />
                        <span>عدد الطلبات</span>
                      </span>
                      <span className="text-base font-black text-stone-900 font-mono tabular-nums block mt-0.5">
                        {cust.ordersCount}
                      </span>
                    </div>

                    <div className="bg-[#FAF5ED]/80 px-3 py-2.5 rounded-xl border border-stone-200/70">
                      <span className="text-[10px] text-stone-500 font-bold flex items-center gap-1">
                        <DollarSign className="w-3 h-3 text-[#4A0E17]" />
                        <span>إجمالي الإنفاق</span>
                      </span>
                      <span className="text-sm font-black text-[#4A0E17] font-mono tabular-nums block mt-0.5 truncate">
                        {formatCurrency(cust.totalSpent)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-[11px] text-stone-600 font-bold pt-1 border-t border-stone-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-stone-400 shrink-0">
                        <Calendar className="w-3.5 h-3.5 text-[#C59B27]" />
                        <span>آخر طلب:</span>
                      </span>
                      <span className="font-mono tabular-nums text-stone-800">
                        {formatRiyadhDate(cust.lastOrderDate)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-stone-400 shrink-0">
                        <MapPin className="w-3.5 h-3.5 text-[#4A0E17]" />
                        <span>المدن:</span>
                      </span>
                      <span className="text-stone-700 truncate">{cust.cities.join("، ")}</span>
                    </div>
                  </div>
                </div>

                {/* شريط الإجراءات السفلي المتساوي الارتفاع */}
                <div className="px-4 py-3 bg-[#FAF5ED]/60 border-t border-stone-200/70 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenWhatsApp(cust)}
                    className="h-9 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                    title="مراسلة فورية عبر الواتساب"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>واتساب</span>
                  </button>

                  <a
                    href={`tel:${cust.phone}`}
                    className="h-9 bg-white hover:bg-stone-50 text-[#4A0E17] border border-stone-200 hover:border-[#4A0E17]/40 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                    title="اتصال هاتفي"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#C59B27]" />
                    <span>اتصال</span>
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* الترقيم (Pagination) */}
      {totalPages > 1 && (
        <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center justify-between text-xs font-bold">
          <span className="text-stone-500">
            صفحة <strong className="text-[#4A0E17] font-mono tabular-nums">{page}</strong> من{" "}
            <strong className="text-[#4A0E17] font-mono tabular-nums">{totalPages}</strong> (إجمالي{" "}
            <strong className="font-mono tabular-nums">{totalFiltered}</strong> عميل)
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
    </div>
  );
};
