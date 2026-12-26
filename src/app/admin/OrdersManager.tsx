"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import {
  ShoppingBag,
  Printer,
  X,
  Download,
  CheckCircle2,
  Loader2,
  Search,
  Filter,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { calculateOrderFinancials, formatCurrency } from "@/lib/orderPricing";
import { sanitizeExcelCell } from "@/lib/excelExport";
import { AdminStats } from "./AdminStats";
import { OrderCard } from "./OrderCard";
import { NumericInput } from "./NumericInput";

const TRUSTED_MAPS_REGEX = /^https:\/\/(www\.)?google\.com\/maps\?q=-?\d+(\.\d+)?,-?\d+(\.\d+)?$/;

function extractTrustedMapsLinks(notes?: string): string[] {
  if (!notes) return [];
  return notes
    .replace(/[\[\]|]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => TRUSTED_MAPS_REGEX.test(w));
}

export interface OrderItem {
  id?: string;
  title?: string;
  price?: number | string;
  quantity: number;
  portion?: string;
  portionNote?: string;
  image?: string;
  [key: string]: unknown;
}

export interface AdminOrder {
  id: string;
  customer_name?: string;
  customer_phone?: string;
  city?: string;
  district?: string;
  street?: string;
  notes?: string;
  is_gift?: boolean;
  recipient_name?: string;
  gift_message?: string;
  items?: OrderItem[];
  subtotal?: number | string;
  discount_amount?: number | string;
  delivery_fee?: number | string;
  total_amount: number | string;
  coupon_code?: string | null;
  payment_method?: string;
  status?: string;
  created_at?: string;
}

interface OrdersManagerProps {
  productsCount: number;
  couponsCount: number;
  refreshKey?: number;
  onTotalCountChange?: (count: number) => void;
  fetchData: () => Promise<void>;
}

const ORDERS_PAGE_SIZE = 20;

export const OrdersManager: React.FC<OrdersManagerProps> = ({
  productsCount,
  couponsCount,
  refreshKey = 0,
  onTotalCountChange,
  fetchData,
}) => {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [totalAllOrders, setTotalAllOrders] = useState(0);
  const [totalRevenue, setTotalRevenue] = useState(0);

  const [selectedOrderForPrint, setSelectedOrderForPrint] = useState<AdminOrder | null>(null);
  const [editingOrder, setEditingOrder] = useState<AdminOrder | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [copiedCourierId, setCopiedCourierId] = useState<string | null>(null);

  // حالات البحث والتصفية السريعة
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const editingOrderRef = useRef<AdminOrder | null>(null);
  useEffect(() => {
    editingOrderRef.current = editingOrder;
  }, [editingOrder]);

  const loadOrdersPage = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoadingOrders(true);
      }
      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(ORDERS_PAGE_SIZE),
          status: statusFilter,
          search: debouncedSearch,
        });
        const res = await fetch(`/api/admin/orders?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
        setTotalFiltered(Number(data.total) || 0);
        setTotalAllOrders(Number(data.totalAllOrders) || 0);
        setTotalRevenue(Number(data.totalRevenue) || 0);
        setTotalPages(Math.max(1, Number(data.totalPages) || 1));
        if (onTotalCountChange && typeof data.totalAllOrders === "number") {
          onTotalCountChange(data.totalAllOrders);
        }
      } catch (err) {
        console.error("Failed to fetch paginated orders:", err);
      } finally {
        if (!silent) {
          setLoadingOrders(false);
        }
      }
    },
    [page, statusFilter, debouncedSearch, onTotalCountChange]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrdersPage(false);
    }, 0);
    return () => clearTimeout(timer);
  }, [loadOrdersPage, refreshKey]);

  // استماع للحدث الصامت من لوحة التحكم لتحديث الطلبات والإحصائيات دون إغلاق نافذة التعديل
  useEffect(() => {
    const handleSilentSync = () => {
      if (editingOrderRef.current !== null) return;
      void loadOrdersPage(true);
    };
    window.addEventListener("badem_admin_orders_sync", handleSilentSync);
    return () => {
      window.removeEventListener("badem_admin_orders_sync", handleSilentSync);
    };
  }, [loadOrdersPage]);

  const filteredOrders = orders;

  // تحديث حالة الطلب
  const handleUpdateOrderStatus = useCallback(async (orderId: string, status: string) => {
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل التحديث");
      await loadOrdersPage();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "فشل التحديث";
      console.error("Failed to update status:", err);
      alert("تعذر تحديث حالة الطلب: " + msg);
    }
  }, [loadOrdersPage]);

  // حذف الطلب نهائياً
  const handleDeleteOrder = useCallback(async (orderId: string) => {
    const isConfirmed = window.confirm("هل أنت متأكد من حذف هذا الطلب نهائياً من قاعدة البيانات؟");
    if (!isConfirmed) return;

    try {
      const res = await fetch(`/api/admin/orders?id=${encodeURIComponent(orderId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطأ أثناء الحذف");
      await loadOrdersPage();
      await fetchData();
      alert("تم حذف الطلب بنجاح ✅");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطأ أثناء الحذف";
      alert("حدث خطأ أثناء الحذف: " + msg);
    }
  }, [loadOrdersPage, fetchData]);

  // حفظ التعديلات الشاملة للطلب
  const handleSaveOrderChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    setIsProcessing(true);

    try {
      const financials = calculateOrderFinancials(editingOrder);

      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editingOrder.id,
          customer_name: editingOrder.customer_name?.trim() || "",
          customer_phone: editingOrder.customer_phone?.trim() || "",
          city: editingOrder.city?.trim() || "",
          district: editingOrder.district?.trim() || "",
          street: editingOrder.street?.trim() || "",
          total_amount: Number(editingOrder.total_amount) || financials.finalTotal,
          delivery_fee: financials.deliveryFee,
          status: editingOrder.status || "pending",
          notes: editingOrder.notes || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "خطأ أثناء التحديث");

      await loadOrdersPage();
      setEditingOrder(null);
      alert("تم تحديث بيانات الطلب بنجاح ✅");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "خطأ أثناء التحديث";
      alert("حدث خطأ أثناء التحديث: " + msg);
    } finally {
      setIsProcessing(false);
    }
  };

  // 📋 نسخ بيانات الإرسال للمندوب بنقرة واحدة
  const handleCopyCourierDetails = (ord: AdminOrder) => {
    const fin = calculateOrderFinancials(ord);
    const cleanPhone = (ord.customer_phone || "").trim();

    const trustedLinks = extractTrustedMapsLinks(ord.notes);
    const gpsLink = trustedLinks[0] || "";

    const dispatchText = `📦 *طلب توصيل جديد - متجر بادَم BADEM*
━━━━━━━━━━━━━━━━━━━
🆔 *رقم الطلب:* #${ord.id}
👤 *العميل:* ${ord.customer_name || "عميل بادَم"}
📱 *الجوال:* ${cleanPhone}
📍 *العنوان:* ${ord.city || "الرياض"} - ${ord.district || ""} ${ord.street ? `(${ord.street})` : ""}
${gpsLink ? `🗺️ *رابط اللوكيشن GPS:*\n${gpsLink}\n` : ""}💰 *المطلوب تحصيله:* ${formatCurrency(fin.finalTotal)}
💳 *طريقة الدفع:* ${ord.payment_method || "تحويل بنكي"}
━━━━━━━━━━━━━━━━━━━`;

    navigator.clipboard.writeText(dispatchText);
    setCopiedCourierId(ord.id);
    setTimeout(() => setCopiedCourierId(null), 2500);
  };

  // 💬 مراسلة العميل بالواتساب المباشر وفق حالة الطلب
  const handleOpenCustomerWhatsApp = (ord: AdminOrder) => {
    if (!ord.customer_phone) return;
    const cleanPhone = ord.customer_phone.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.startsWith("05")
      ? `966${cleanPhone.slice(1)}`
      : cleanPhone.startsWith("5")
      ? `966${cleanPhone}`
      : cleanPhone;

    const statusMessages: Record<string, string> = {
      pending: `مرحباً أستاذ ${ord.customer_name || ""}، تم استلام طلبك رقم (#${ord.id}) بنجاح في متجر بادَم للبقلاوة الفاخرة  سيتم البدء في تجهيزه حالاً.`,
      baking: `مرحباً أستاذ ${ord.customer_name || ""}، تم استلام طلبك رقم (#${ord.id}) بنجاح في متجر بادَم للبقلاوة الفاخرة وجاري تجهيزه حالاً.`,
      delivering: `مرحباً أستاذ ${ord.customer_name || ""}، طلبك الفاخر رقم (#${ord.id}) خرج الآن مع المندوب وهو في طريقه لعنوانكم 🚚📍`,
      completed: `مرحباً أستاذ ${ord.customer_name || ""}، نرجو أن تكون قد استمتعت بطلبك من بادَم (#${ord.id})! بالعافية ونسعد بخدمتك دائماً `,
    };

    const text = statusMessages[ord.status || "pending"] || statusMessages.pending;
    const url = `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // تصدير ملف Excel مدقق محاسبياً
  const exportOrdersToExcel = () => {
    if (orders.length === 0) {
      alert("لا توجد طلبات مسجلة لتصديرها حالياً.");
      return;
    }

    const tableRows = orders.map((o) => {
      const fin = calculateOrderFinancials(o);

      return `
      <tr>
        <td style="text-align: center; font-weight: bold; mso-number-format:'\\@';">${sanitizeExcelCell(o.id)}</td>
        <td style="text-align: center;">${sanitizeExcelCell(o.created_at ? new Date(o.created_at).toLocaleString("ar-SA") : "")}</td>
        <td style="text-align: right; font-weight: bold;">${sanitizeExcelCell(o.customer_name)}</td>
        <td style="text-align: center; mso-number-format:'\\@';">${sanitizeExcelCell(o.customer_phone)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(o.city)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(o.district)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(o.street)}</td>
        <td style="text-align: center;">${sanitizeExcelCell(o.payment_method)}</td>
        <td style="text-align: center; font-weight: bold;">${sanitizeExcelCell(o.status)}</td>
        <td style="text-align: center;">${fin.subtotal.toFixed(2)}</td>
        <td style="text-align: center;">${fin.discount.toFixed(2)}</td>
        <td style="text-align: center;">${fin.deliveryFee.toFixed(2)}</td>
        <td style="text-align: center; font-weight: bold; color: #4A0E17;">${fin.finalTotal.toFixed(2)}</td>
        <td style="text-align: right;">${sanitizeExcelCell(o.notes)}</td>
      </tr>
      `;
    }).join("");

    const excelTemplate = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta http-equiv="content-type" content="application/vnd.ms-excel; charset=UTF-8">
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>سجل طلبات بادَم</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayRightToLeft/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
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
              <th>رقم الطلب</th>
              <th>تاريخ الطلب</th>
              <th>اسم العميل</th>
              <th>رقم الجوال</th>
              <th>المدينة</th>
              <th>الحي</th>
              <th>تفاصيل العنوان</th>
              <th>طريقة الدفع</th>
              <th>حالة الطلب</th>
              <th>قيمة المنتجات (ر.س)</th>
              <th>الخصم (ر.س)</th>
              <th>رسوم التوصيل (ر.س)</th>
              <th>المبلغ الإجمالي (ر.س)</th>
              <th>ملاحظات وموقع GPS</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([excelTemplate], { type: "application/vnd.ms-excel;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `badem_orders_${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };


  return (
    <div className="space-y-6 select-none">
      
      {/* 📊 الإحصائيات وشريط التاريخ الحي الموحد (تم استدعاؤها عبر AdminStats) */}
      <AdminStats
        totalRevenue={totalRevenue}
        ordersCount={totalAllOrders}
        productsCount={productsCount}
        couponsCount={couponsCount}
      />

      {/* 🔍 شريط البحث والتصفية المتقدم وتصدير Excel */}
      <div className="bg-white p-4 sm:p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          
          <div className="relative flex-1">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث برقم الطلب، اسم العميل، الجوال، المدينة..."
              className="w-full bg-[#FAF5ED] border border-stone-200 rounded-2xl pr-10 pl-4 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
            />
            <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400 hover:text-stone-600"
              >
                مسح
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={exportOrdersToExcel}
            className="px-5 py-2.5 bg-[#4A0E17] hover:bg-[#36070E] text-white rounded-2xl text-xs font-black shadow-md transition flex items-center justify-center gap-2 border border-[#C59B27]/40 cursor-pointer active:scale-95 shrink-0"
          >
            <Download className="w-4 h-4 text-[#E5C058]" />
            <span>تصدير Excel ({filteredOrders.length})</span>
          </button>
        </div>

        {/* أزرار الفلترة */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="text-[11px] font-bold text-stone-400 flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>الحالة:</span>
          </span>
          {[
            { id: "all", label: "الكل" },
            { id: "received", label: "📦 استلام الطلب" },
            { id: "delivering", label: "🚚 مع المندوب" },
            { id: "completed", label: "✅ مكتمل" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => { setStatusFilter(tab.id); setPage(1); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-[#4A0E17] text-white shadow-xs"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 📋 قائمة الطلبات مع التفصيل المالي وأزرار العمليات السريعة */}
      <div className="space-y-4">
        {loadingOrders ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-stone-200 text-stone-400 shadow-2xs space-y-2">
            <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#4A0E17]" />
            <p className="font-bold text-xs text-stone-600">جاري تحميل الطلبات...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-3xl border border-stone-200 text-stone-400 shadow-2xs space-y-2">
            <ShoppingBag className="w-12 h-12 mx-auto stroke-[1.5] text-stone-300" />
            <p className="font-bold text-sm text-stone-700">لا توجد طلبات مطابقة للبحث أو الفلتر المختار.</p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => { setSearchQuery(""); setStatusFilter("all"); }}
                className="text-xs font-bold text-[#4A0E17] underline cursor-pointer"
              >
                إعادة ضبط البحث
              </button>
            )}
          </div>
        ) : (
          filteredOrders.map((ord) => (
            <OrderCard
              key={ord.id}
              order={ord}
              isCourierCopied={copiedCourierId === ord.id}
              onUpdateStatus={handleUpdateOrderStatus}
              onEdit={setEditingOrder}
              onPrint={setSelectedOrderForPrint}
              onDelete={handleDeleteOrder}
              onCopyCourier={handleCopyCourierDetails}
              onOpenWhatsApp={handleOpenCustomerWhatsApp}
            />
          ))
        )}

        {/* 🔢 شريط التنقل بين الصفحات (Server-Side Pagination) */}
        {totalPages > 1 && (
          <div className="bg-white p-3.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center justify-between text-xs font-bold">
            <span className="text-stone-500">
              صفحة <strong className="text-[#4A0E17] font-mono">{page}</strong> من{" "}
              <strong className="text-[#4A0E17] font-mono">{totalPages}</strong> (إجمالي{" "}
              <strong className="font-mono">{totalFiltered}</strong> طلب)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loadingOrders}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-xl bg-[#FAF5ED] border border-stone-200 text-[#4A0E17] hover:bg-stone-100 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer transition"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>السابق</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages || loadingOrders}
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

      {/* ✏️ نافذة تعديل بيانات الطلب */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-3xl p-6 sm:p-8 shadow-2xl border border-[#4A0E17]/20 space-y-5 text-[#2D2321] relative max-h-[90vh] overflow-y-auto overscroll-contain">
            
            <div className="flex items-center justify-between border-b border-stone-200 pb-4">
              <div>
                <h3 className="text-lg font-black text-[#4A0E17]">تعديل بيانات الطلب #{editingOrder.id}</h3>
                <p className="text-xs text-stone-400 mt-0.5">قم بتحديث معلومات العميل أو العنوان أو إجمالي الحساب</p>
              </div>
              <button 
                type="button"
                onClick={() => setEditingOrder(null)} 
                className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 cursor-pointer transition active:scale-90"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveOrderChanges} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">اسم العميل:</label>
                  <input
                    type="text"
                    value={editingOrder.customer_name || ""}
                    onChange={(e) => setEditingOrder({ ...editingOrder, customer_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17] font-bold"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">رقم الجوال:</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingOrder.customer_phone || ""}
                    onChange={(e) => setEditingOrder({ ...editingOrder, customer_phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17] font-mono text-right"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">المدينة:</label>
                  <input
                    type="text"
                    value={editingOrder.city || ""}
                    onChange={(e) => setEditingOrder({ ...editingOrder, city: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">الحي:</label>
                  <input
                    type="text"
                    value={editingOrder.district || ""}
                    onChange={(e) => setEditingOrder({ ...editingOrder, district: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">الشارع وتفاصيل العنوان:</label>
                <input
                  type="text"
                  value={editingOrder.street || ""}
                  onChange={(e) => setEditingOrder({ ...editingOrder, street: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">المبلغ الإجمالي (ر.س):</label>
                  <NumericInput
                    allowDecimal
                    min={0}
                    suffix="ر.س"
                    value={editingOrder.total_amount ?? ""}
                    onChange={(val) => setEditingOrder({ ...editingOrder, total_amount: val })}
                    className="bg-stone-50"
                    required
                    ariaLabel="المبلغ الإجمالي"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-stone-700 mb-1">حالة الطلب:</label>
                  <select
                    value={!editingOrder.status || editingOrder.status === "baking" ? "pending" : editingOrder.status}
                    onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17] font-bold cursor-pointer"
                  >
                    <option value="pending">📦 استلام الطلب</option>
                    <option value="delivering">🚚 مع المندوب</option>
                    <option value="completed">✅ مكتمل ومسلم</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">الملاحظات ورابط الموقع:</label>
                <textarea
                  rows={2}
                  value={editingOrder.notes || ""}
                  onChange={(e) => setEditingOrder({ ...editingOrder, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-xs bg-stone-50 border border-stone-200 rounded-xl focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-stone-200">
                <button
                  type="button"
                  onClick={() => setEditingOrder(null)}
                  className="px-5 py-2.5 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-bold transition cursor-pointer active:scale-95"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-6 py-2.5 rounded-xl bg-[#4A0E17] hover:bg-[#36070E] active:scale-95 text-white text-xs font-black shadow-md transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  <span>{isProcessing ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

      {/* 🖨️ نافذة طباعة الفاتورة الفاخرة */}
      {selectedOrderForPrint && (() => {
        const printFin = calculateOrderFinancials(selectedOrderForPrint);

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white print:static">
            <div className="bg-white w-full max-w-lg rounded-3xl p-8 shadow-2xl border border-[#4A0E17]/20 space-y-6 text-[#2D2321] relative max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none print:border-none print:p-6 print:w-full">
              
              <button 
                type="button"
                onClick={() => setSelectedOrderForPrint(null)} 
                className="absolute top-6 left-6 w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 cursor-pointer print:hidden transition active:scale-90"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="text-center space-y-1.5 border-b border-stone-200 pb-5">
                <h2 className="text-xl font-black text-[#4A0E17] font-brand tracking-wider">BADEM BAKLAVA</h2>
                <p className="text-xs text-[#C59B27] font-bold">بادَم للحلويات الفاخرة والضيافة</p>
                <p className="text-[10px] text-stone-400">فاتورة تسليم مبيعات رسمية • www.bademsa.com</p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-[#FAF5ED] p-4 rounded-2xl border border-stone-200/60">
                <div className="space-y-1">
                  <p><span className="text-stone-400">رقم الفاتورة:</span> <strong className="font-mono text-[#4A0E17]">#{selectedOrderForPrint.id}</strong></p>
                  <p><span className="text-stone-400">تاريخ الطلب:</span> <strong>{selectedOrderForPrint.created_at
                      ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
                          timeZone: "Asia/Riyadh",
                          dateStyle: "medium",
                          timeStyle: "short",
                          hour12: true,
                        })
                          .format(new Date(selectedOrderForPrint.created_at))
                          .replace("ص", "صباحاً")
                          .replace("م", "مساءً")
                      : ""}</strong></p>
                </div>
                <div className="space-y-1 text-left rtl:text-right">
                  <p><span className="text-stone-400">العميل:</span> <strong>{selectedOrderForPrint.customer_name}</strong></p>
                  <p><span className="text-stone-400">الجوال:</span> <strong dir="ltr" className="font-mono">{selectedOrderForPrint.customer_phone}</strong></p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-black text-stone-400 border-b border-stone-200 pb-1 flex justify-between">
                  <span>الصنف والوصف</span>
                  <span>المبلغ</span>
                </div>
                <div className="space-y-2 text-xs divide-y divide-stone-100">
                  {Array.isArray(selectedOrderForPrint.items) && selectedOrderForPrint.items.map((it, i) => (
                    <div key={i} className="flex justify-between items-center pt-2">
                      <span className="font-medium text-stone-800">{it.quantity}× {it.title} ({it.portion || it.portionNote || "قياسي"})</span>
                      <span className="font-bold font-mono text-[#4A0E17]">{(Number(it.price || 0) * it.quantity).toFixed(2)} ر.س</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* الملخص المالي المحاسبي الدقيق في الفاتورة عبر المحرك المالي */}
              <div className="border-t border-stone-200 pt-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-stone-600">
                  <span>قيمة المنتجات:</span>
                  <span className="font-mono font-bold">{formatCurrency(printFin.subtotal)}</span>
                </div>

                <div className="flex justify-between text-stone-600">
                  <span>رسوم التوصيل:</span>
                  <span className="font-mono font-bold">
                    {printFin.deliveryFee > 0 ? formatCurrency(printFin.deliveryFee) : "مجاناً (0.00 ر.س)"}
                  </span>
                </div>

                {printFin.discount > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>الخصم المطبق:</span>
                    <span className="font-mono">- {formatCurrency(printFin.discount)}</span>
                  </div>
                )}

                <div className="flex justify-between items-center text-base font-black text-[#4A0E17] pt-2 border-t border-stone-200">
                  <span>المبلغ الإجمالي النهائي:</span>
                  <span className="font-mono">{formatCurrency(printFin.finalTotal)}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-dashed border-stone-200 text-[10px] text-stone-400 flex justify-between items-end">
                <div>
                  <p>شكراً لاختياركم بادَم</p>
                  <p>نتطلع لخدمتكم دائماً بأجود الحلويات الطازجة.</p>
                </div>
                <div className="text-center space-y-4">
                  <div className="w-32 border-b border-stone-300" />
                  <span>توقيع المندوب / المستلم</span>
                </div>
              </div>

              <div className="pt-2 print:hidden">
                <button 
                  type="button"
                  onClick={() => window.print()} 
                  className="w-full bg-[#4A0E17] hover:bg-[#36070E] active:scale-95 text-white py-3 rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
                >
                  <Printer className="w-4 h-4 text-[#C59B27]" />
                  <span>طباعة الفاتورة الرسمية</span>
                </button>
              </div>

            </div>
          </div>
        );
      })()}

    </div>
  );
};