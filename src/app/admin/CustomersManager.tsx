"use client";

import React, { useState, useEffect, useCallback } from "react";
import { 
  Users, Crown, Star, Phone, MessageCircle, 
  Search, Download, DollarSign, MapPin, 
  Calendar, ArrowUpDown, ChevronRight, ChevronLeft, Loader2
} from "lucide-react";
import { formatCurrency } from "@/lib/orderPricing";
import { sanitizeExcelCell } from "@/lib/excelExport";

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

export const CustomersManager: React.FC = () => {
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
    void fetchCustomers();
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

    const message = `أهلاً بك أستاذ ${customer.name} في متجر بادَم للبقلاوة الفاخرة ✨\nيسعدنا دائماً اختيارك لضيافتك ويسرنا تقديم خدمة حصرية لكم دائماً `;
    window.open(`https://wa.me/${intlPhone}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  };

  // تصدير دليل العملاء إلى ملف Excel
  const exportCustomersToExcel = () => {
    if (customersList.length === 0) {
      alert("لا يوجد عملاء مسجلون للتصدير.");
      return;
    }

    const rows = customersList.map((c) => `
      <tr>
        <td style="text-align: right; font-weight: bold;">${sanitizeExcelCell(c.name)}</td>
        <td style="text-align: center; mso-number-format:'\\@'; font-weight: bold;">${sanitizeExcelCell(c.phone)}</td>
        <td style="text-align: center;">${c.tier === "vip" ? "عميل VIP" : c.tier === "loyal" ? "عميل مخلص" : "عميل جديد"}</td>
        <td style="text-align: center;">${c.ordersCount}</td>
        <td style="text-align: center; font-weight: bold; color: #4A0E17;">${c.totalSpent.toFixed(2)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(c.cities.join(" - "))}</td>
        <td style="text-align: center;">${sanitizeExcelCell(new Date(c.lastOrderDate).toLocaleDateString("ar-SA"))}</td>
      </tr>
    `).join("");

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
    <div className="space-y-6 select-none">
      
      {/* 📊 بطاقات مؤشرات قاعدة العملاء الفاخرة */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
        
        <div className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-2xs space-y-1">
          <span className="text-[10px] text-stone-400 font-bold block">إجمالي العملاء المميزين</span>
          <div className="flex items-center justify-between">
            <span className="text-xl font-black text-stone-800 font-mono">
              {stats.total} <span className="text-xs font-bold font-sans">عميل</span>
            </span>
            <div className="w-9 h-9 rounded-2xl bg-[#4A0E17]/10 flex items-center justify-center text-[#4A0E17]">
              <Users className="w-4 h-4" />
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-2xs space-y-1">
          <span className="text-[10px] text-stone-400 font-bold block">عملاء VIP</span>
          <div className="flex items-center justify-between">
            <span className="text-xl font-black text-amber-700 font-mono">
              {stats.vip} <span className="text-xs font-bold font-sans">عميل</span>
            </span>
            <div className="w-9 h-9 rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-700">
              <Crown className="w-4 h-4 text-[#C59B27]" />
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-2xs space-y-1">
          <span className="text-[10px] text-stone-400 font-bold block">العملاء الدائمون (Loyal)</span>
          <div className="flex items-center justify-between">
            <span className="text-xl font-black text-emerald-800 font-mono">
              {stats.loyal} <span className="text-xs font-bold font-sans">عميل</span>
            </span>
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-700">
              <Star className="w-4 h-4 text-emerald-600" />
            </div>
          </div>
        </div>

        <div className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-2xs space-y-1">
          <span className="text-[10px] text-stone-400 font-bold block">متوسط صرف العميل (LTV)</span>
          <div className="flex items-center justify-between">
            <span className="text-lg font-black text-[#4A0E17] font-mono">
              {stats.avgSpend.toFixed(0)} <span className="text-xs font-bold font-sans">ر.س</span>
            </span>
            <div className="w-9 h-9 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-700">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
        </div>

      </div>

      {/* 🔍 أدوات البحث، التصفية المتقدمة، الترتيب، وتصدير Excel */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3.5">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم، رقم الجوال، أو المدينة..."
              className="w-full bg-[#FAF5ED] border border-stone-200 rounded-2xl pr-10 pl-4 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
            />
            <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400 hover:text-stone-600 cursor-pointer"
              >
                مسح
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {/* خيارات الترتيب */}
            <div className="flex items-center gap-1.5 bg-[#FAF5ED] px-3 py-1.5 rounded-2xl border border-stone-200 text-xs font-bold text-stone-700">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#C59B27]" />
              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value as "spent" | "orders" | "recent"); setPage(1); }}
                className="bg-transparent font-bold focus:outline-hidden cursor-pointer"
              >
                <option value="spent">الأعلى مشتريات (LTV)</option>
                <option value="orders">الأكثر طلباً</option>
                <option value="recent">الأحدث نشاطاً</option>
              </select>
            </div>

            <button
              type="button"
              onClick={exportCustomersToExcel}
              className="px-4 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-2xl text-xs font-black shadow-md transition flex items-center justify-center gap-1.5 border border-[#C59B27]/40 cursor-pointer active:scale-95 shrink-0"
              title="تصدير بيانات وأرقام العملاء لحملات التسويق"
            >
              <Download className="w-3.5 h-3.5 text-[#E5C058]" />
              <span className="hidden sm:inline">تصدير الدليل</span>
            </button>
          </div>

        </div>

        {/* فلاتر العضوية */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="text-[11px] font-bold text-stone-400 shrink-0">تصنيف العميل:</span>
          {[
            { id: "all", label: `الكل (${stats.total})` },
            { id: "vip", label: ` VIP (${stats.vip})` },
            { id: "loyal", label: `⭐ دائمون (${stats.loyal})` },
            { id: "new", label: `✨ جدد (${Math.max(0, stats.total - stats.vip - stats.loyal)})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setSelectedTier(tab.id as typeof selectedTier); setPage(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                selectedTier === tab.id
                  ? "bg-[#4A0E17] text-white shadow-xs font-black"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 👥 جدول وبطاقات دليل العملاء */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-stone-200 text-stone-400 shadow-2xs space-y-2">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#4A0E17]" />
            <p className="font-bold text-xs text-stone-600">جاري تحميل دليل العملاء...</p>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-stone-200 text-stone-400 shadow-2xs space-y-2">
            <Users className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
            <p className="font-bold text-sm text-stone-700">لم يتم العثور على عملاء مطابقين للبحث المختار.</p>
          </div>
        ) : (
          filteredCustomers.map((cust) => {
            return (
              <div
                key={cust.phone}
                className="bg-white rounded-3xl p-4 sm:p-5 border border-stone-200/90 shadow-2xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition hover:border-[#4A0E17]/40"
              >
                {/* هوية العميل وتفاصيله */}
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-sm shrink-0 shadow-2xs ${
                    cust.tier === "vip" 
                      ? "bg-gradient-to-br from-[#4A0E17] to-[#2B050B] text-[#E5C058] border border-[#C59B27]/40" 
                      : cust.tier === "loyal"
                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                      : "bg-stone-100 text-stone-700 border border-stone-200"
                  }`}>
                    {cust.tier === "vip" ? <Crown className="w-5 h-5 text-[#E5C058]" /> : cust.name.slice(0, 1)}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs sm:text-sm font-black text-stone-900 truncate">
                        {cust.name}
                      </h4>

                      {/* شارة التميز */}
                      {cust.tier === "vip" && (
                        <span className="text-[9.5px] bg-[#4A0E17]/10 text-[#4A0E17] border border-[#4A0E17]/30 font-black px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Crown className="w-3 h-3 text-[#C59B27]" />
                          <span>عميل VIP</span>
                        </span>
                      )}

                      {cust.tier === "loyal" && (
                        <span className="text-[9.5px] bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold px-2 py-0.5 rounded-full">
                          عميل دائم
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-stone-500 text-[11px] font-medium flex-wrap">
                      <span className="font-mono font-bold text-stone-800" dir="ltr">
                        {cust.phone}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#C59B27]" />
                        <span>{cust.cities.join("، ")}</span>
                      </span>
                      <span className="flex items-center gap-1 text-[10px] text-stone-400">
                        <Calendar className="w-3 h-3" />
                        <span>آخر طلب: {new Date(cust.lastOrderDate).toLocaleDateString("ar-SA")}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* الأرقام المالية وأزرار الإجراءات السريعة */}
                <div className="flex items-center justify-between md:justify-end gap-4 w-full md:w-auto pt-3 md:pt-0 border-t md:border-t-0 border-stone-100">
                  
                  {/* إحصائيات العميل الحسابية */}
                  <div className="flex items-center gap-4 text-left rtl:text-right">
                    <div className="bg-[#FAF5ED] px-3.5 py-2 rounded-2xl border border-stone-200/70 text-center">
                      <span className="block text-[9.5px] text-stone-400 font-bold">الطلبات</span>
                      <span className="font-mono font-black text-xs text-stone-800">
                        {cust.ordersCount}
                      </span>
                    </div>

                    <div className="bg-[#FAF5ED] px-3.5 py-2 rounded-2xl border border-stone-200/70 text-center">
                      <span className="block text-[9.5px] text-stone-400 font-bold">إجمالي المشتريات</span>
                      <span className="font-mono font-black text-xs text-[#4A0E17]">
                        {formatCurrency(cust.totalSpent)}
                      </span>
                    </div>
                  </div>

                  {/* أزرار الاتصال والواتساب الفورية */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenWhatsApp(cust)}
                      className="px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200/80 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs active:scale-95"
                      title="مراسلة فورية عبر الواتساب"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="hidden sm:inline">واتساب</span>
                    </button>

                    <a
                      href={`tel:${cust.phone}`}
                      className="p-2 bg-stone-100 hover:bg-stone-200 text-stone-700 border border-stone-200 rounded-xl transition cursor-pointer shadow-2xs active:scale-95"
                      title="اتصال هاتفي"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#4A0E17]" />
                    </a>
                  </div>

                </div>

              </div>
            );
          })
        )}

        {totalPages > 1 && (
          <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">
              صفحة <strong className="text-[#4A0E17] font-mono">{page}</strong> من{" "}
              <strong className="text-[#4A0E17] font-mono">{totalPages}</strong> (إجمالي{" "}
              <strong className="font-mono">{totalFiltered}</strong> عميل)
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

    </div>
  );
};