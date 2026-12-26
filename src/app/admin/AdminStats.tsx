"use client";

import React, { useState, useEffect } from "react";
import { TrendingUp, ShoppingBag, Package, Tag, CalendarClock, Clock } from "lucide-react";
import { formatCurrency } from "@/lib/orderPricing";

interface AdminStatsProps {
  totalRevenue: number;
  ordersCount: number;
  productsCount: number;
  couponsCount: number;
}

function formatRiyadhLiveClock(date: Date): { dateStr: string; timeStr: string } {
  const timeStr = new Intl.DateTimeFormat("ar-SA", {
    timeZone: "Asia/Riyadh",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace("ص", "صباحاً")
    .replace("م", "مساءً");

  const dateStr = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
    timeZone: "Asia/Riyadh",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  return { dateStr, timeStr };
}

export const AdminStats: React.FC<AdminStatsProps> = ({
  totalRevenue = 0,
  ordersCount = 0,
  productsCount = 0,
  couponsCount = 0,
}) => {
  const [riyadhClock, setRiyadhClock] = useState<{ dateStr: string; timeStr: string }>({
    dateStr: "",
    timeStr: "",
  });

  // تحديث التاريخ والوقت الحي بتوقيت الرياض كل ثانية (آمن ضد Hydration و React 19 ESLint)
  useEffect(() => {
    const updateClock = () => {
      setRiyadhClock(formatRiyadhLiveClock(new Date()));
    };

    const initTimer = setTimeout(updateClock, 0);
    const tickInterval = setInterval(updateClock, 1000);

    return () => {
      clearTimeout(initTimer);
      clearInterval(tickInterval);
    };
  }, []);

  return (
    <div className="space-y-3.5 select-none">
      {/* 📅 شريط التاريخ الميلادي والوقت الحي بتوقيت الرياض */}
      <div className="bg-white/95 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-stone-200/90 flex flex-wrap items-center justify-between gap-2.5 text-xs font-bold text-stone-600 shadow-2xs">
        <div className="flex items-center flex-wrap gap-2.5">
          <div className="flex items-center gap-1.5 text-stone-700">
            <CalendarClock className="w-4 h-4 text-[#C59B27] shrink-0" />
            <span className="min-h-[1rem]">{riyadhClock.dateStr}</span>
          </div>

          {riyadhClock.timeStr && (
            <div className="inline-flex items-center gap-1.5 bg-[#FAF5ED] border border-[#C59B27]/35 px-2.5 py-1 rounded-xl text-[11px] font-black text-[#4A0E17]">
              <Clock className="w-3.5 h-3.5 text-[#C59B27] shrink-0" />
              <span className="font-mono tabular-nums">{riyadhClock.timeStr}</span>
              <span className="text-[9.5px] font-bold text-stone-400">توقيت الرياض</span>
            </div>
          )}
        </div>

        <span className="text-[10.5px] bg-emerald-50 text-emerald-800 px-3 py-1 rounded-full border border-emerald-200/70 font-black flex items-center gap-1.5 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>المحرك المالي متصل ولحظي (Live)</span>
        </span>
      </div>

      {/* 📊 بطاقات الإحصائيات الأربع الرقمية الفخمة */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {/* 1. البطاقة الرئيسية (Hero): إجمالي المبيعات الصافية */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#4A0E17] via-[#3B0810] to-[#32060B] text-white p-4.5 rounded-2xl border border-[#C59B27]/50 shadow-lg space-y-2 group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#E5C058] font-black tracking-wide">
              إجمالي المبيعات الصافية
            </span>
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/35 group-hover:scale-105 transition-transform flex items-center justify-center text-[#E5C058] shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl md:text-2xl font-black text-white font-mono tabular-nums tracking-tight truncate">
            {formatCurrency(totalRevenue)}
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-[#E5C058] via-[#C59B27] to-transparent opacity-80" />
        </div>

        {/* 2. عدد الطلبات */}
        <div className="relative overflow-hidden bg-white p-4.5 rounded-2xl border border-stone-200/90 shadow-2xs space-y-2 hover:border-amber-400/60 transition-all group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">عدد الطلبات</span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-200/70 group-hover:scale-105 transition-transform flex items-center justify-center text-amber-700 shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl md:text-2xl font-black text-stone-900 font-mono tabular-nums tracking-tight truncate">
            {ordersCount} <span className="text-xs font-bold font-sans text-stone-500">طلب</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-amber-500/80 to-amber-100" />
        </div>

        {/* 3. الأصناف المعروضة */}
        <div className="relative overflow-hidden bg-white p-4.5 rounded-2xl border border-stone-200/90 shadow-2xs space-y-2 hover:border-emerald-400/60 transition-all group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">الأصناف المعروضة</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-200/70 group-hover:scale-105 transition-transform flex items-center justify-center text-emerald-700 shrink-0">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl md:text-2xl font-black text-stone-900 font-mono tabular-nums tracking-tight truncate">
            {productsCount} <span className="text-xs font-bold font-sans text-stone-500">صنف</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-emerald-500/80 to-emerald-100" />
        </div>

        {/* 4. الكوبونات النشطة */}
        <div className="relative overflow-hidden bg-white p-4.5 rounded-2xl border border-stone-200/90 shadow-2xs space-y-2 hover:border-purple-400/60 transition-all group">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-stone-500 font-bold">الكوبونات النشطة</span>
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 border border-purple-200/70 group-hover:scale-105 transition-transform flex items-center justify-center text-purple-700 shrink-0">
              <Tag className="w-4 h-4" />
            </div>
          </div>
          <div className="text-xl md:text-2xl font-black text-stone-900 font-mono tabular-nums tracking-tight truncate">
            {couponsCount} <span className="text-xs font-bold font-sans text-stone-500">كود</span>
          </div>
          <div className="h-1 w-full rounded-full bg-gradient-to-l from-purple-500/80 to-purple-100" />
        </div>
      </div>
    </div>
  );
};
