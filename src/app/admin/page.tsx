"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ShoppingBag,
  Layers,
  Package,
  ImageIcon,
  Tag,
  Medal,
  PackagePlus,
  MessageSquare,
  RefreshCw,
  LogOut,
  Volume2,
  VolumeX,
  Loader2,
  KeyRound,
  X,
  CheckCircle2,
  AlertTriangle,
  Users,
  Menu,
} from "lucide-react";

// المكونات الفرعية المستقلة
import { OrdersManager, type AdminOrder } from "./OrdersManager";
import { CategoriesManager, type CategoryItem } from "./CategoriesManager";
import { ProductsManager, type ProductItem } from "./ProductsManager";
import { BannersManager, type BannerItem } from "./BannersManager";
import { CouponsManager, type CouponItem } from "./CouponsManager";
import { LoyaltyManager, type LoyaltyRewardItem } from "./LoyaltyManager";
import { BoxBuilderSettings } from "./BoxBuilderSettings";
import { ReviewsManager } from "./ReviewsManager";
import { CustomersManager } from "./CustomersManager";
import { NewOrderAlertModal } from "./NewOrderAlertModal";
import { AdminFeedbackProvider, useAdminFeedback } from "./AdminFeedbackProvider";
import { registerServiceWorker, subscribeToWebPush } from "@/lib/pushClient";

type AdminTab =
  | "orders"
  | "customers"
  | "categories"
  | "products"
  | "banners"
  | "coupons"
  | "loyalty"
  | "box_settings"
  | "reviews";

type BadgeCapableNavigator = Omit<Navigator, "setAppBadge" | "clearAppBadge"> & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

const SOUND_PREF_KEY = "badem_admin_sound_enabled";

export default function AdminDashboard() {
  return (
    <AdminFeedbackProvider>
      <AdminDashboardContent />
    </AdminFeedbackProvider>
  );
}

function AdminDashboardContent() {
  const router = useRouter();
  const { showToast } = useAdminFeedback();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState<boolean>(false);

  // بيانات لوحة التحكم العامة
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [banners, setBanners] = useState<BannerItem[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [ordersTotalCount, setOrdersTotalCount] = useState<number>(0);
  const [customersTotalCount, setCustomersTotalCount] = useState<number>(0);
  const [ordersRefreshKey, setOrdersRefreshKey] = useState<number>(0);
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyRewardItem[]>([]);
  const [pointsPerSar, setPointsPerSar] = useState<number>(10);

  // 🔔 حالة نظام التنبيه المستمر للطلبات الجديدة
  const [pendingAlertOrders, setPendingAlertOrders] = useState<AdminOrder[]>([]);
  const [isAcceptingOrder, setIsAcceptingOrder] = useState<boolean>(false);
  const [isAcceptingAllOrders, setIsAcceptingAllOrders] = useState<boolean>(false);
  const [acceptOrderError, setAcceptOrderError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    try {
      const saved = window.localStorage.getItem(SOUND_PREF_KEY);
      return saved === null ? true : saved !== "false";
    } catch {
      return true;
    }
  });

  // نافذة تغيير كلمة مرور الإدارة
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const notificationRequestedRef = useRef<boolean>(false);
  const pushSubscribedRef = useRef<boolean>(false);
  const notifiedOrderIdsRef = useRef<Set<string>>(new Set());
  const dismissedOrderIdsRef = useRef<Set<string>>(new Set());
  const prevPendingCountRef = useRef<number | null>(null);
  const originalTitleRef = useRef<string>("");

  // 🛡️ فحص صلاحية الجلسة عبر السيرفر (كوكي موقّع HttpOnly)
  useEffect(() => {
    let isMounted = true;
    const checkSession = async () => {
      try {
        const res = await fetch("/api/admin/session", { cache: "no-store" });
        if (!res.ok) {
          if (isMounted) router.replace("/login");
          return;
        }
        if (isMounted) {
          setIsAuthenticated(true);
          setIsCheckingAuth(false);
        }
      } catch {
        if (isMounted) router.replace("/login");
      }
    };
    void checkSession();
    return () => {
      isMounted = false;
    };
  }, [router]);

  // 🔊 تهيئة أو إيقاظ AudioContext بشكل صامت وآمن
  const getOrCreateAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === "undefined") return null;
    const AudioCtxClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxClass) return null;

    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtxClass();
    }
    return audioCtxRef.current;
  }, []);

  // 🔔 نغمة جرس بوتيك ملكية ثلاثية صاعدة (C6 ← E6 ← G6) بمزج sine + triangle + overtone 2x
  const playLuxuryOrderAlert = useCallback(() => {
    try {
      const ctx = getOrCreateAudioContext();
      if (!ctx) return;

      const scheduleRoyalChime = (audioCtx: AudioContext) => {
        if (audioCtx.state !== "running") return;
        const now = audioCtx.currentTime;
        const notes = [
          { offset: 0, freq: 1046.5 }, // C6
          { offset: 0.16, freq: 1318.5 }, // E6
          { offset: 0.32, freq: 1568.0 }, // G6
        ];

        for (const note of notes) {
          const startTime = now + note.offset;
          const attackEnd = startTime + 0.008;
          const decayEnd = attackEnd + 0.55;

          const masterGain = audioCtx.createGain();
          masterGain.gain.setValueAtTime(0.0001, startTime);
          masterGain.gain.linearRampToValueAtTime(0.34, attackEnd);
          masterGain.gain.exponentialRampToValueAtTime(0.0001, decayEnd);
          masterGain.connect(audioCtx.destination);

          // الموجة الأساسية الدافئة (sine)
          const sineOsc = audioCtx.createOscillator();
          const sineGain = audioCtx.createGain();
          sineOsc.type = "sine";
          sineOsc.frequency.setValueAtTime(note.freq, startTime);
          sineGain.gain.setValueAtTime(0.65, startTime);
          sineOsc.connect(sineGain);
          sineGain.connect(masterGain);

          // موجة مثلثية لوضوح الجرس (triangle)
          const triOsc = audioCtx.createOscillator();
          const triGain = audioCtx.createGain();
          triOsc.type = "triangle";
          triOsc.frequency.setValueAtTime(note.freq, startTime);
          triGain.gain.setValueAtTime(0.25, startTime);
          triOsc.connect(triGain);
          triGain.connect(masterGain);

          // نغمة توافقية خفيفة (overtone 2x) لبريق بوتيك فاخر
          const overtoneOsc = audioCtx.createOscillator();
          const overtoneGain = audioCtx.createGain();
          overtoneOsc.type = "sine";
          overtoneOsc.frequency.setValueAtTime(note.freq * 2, startTime);
          overtoneGain.gain.setValueAtTime(0.12, startTime);
          overtoneOsc.connect(overtoneGain);
          overtoneGain.connect(masterGain);

          sineOsc.start(startTime);
          triOsc.start(startTime);
          overtoneOsc.start(startTime);

          const stopTime = decayEnd + 0.02;
          sineOsc.stop(stopTime);
          triOsc.stop(stopTime);
          overtoneOsc.stop(stopTime);
        }
      };

      if (ctx.state === "running") {
        scheduleRoyalChime(ctx);
      } else {
        void ctx
          .resume()
          .then(() => {
            scheduleRoyalChime(ctx);
          })
          .catch(() => {
            // تجاوز صامت إذا حظر المتصفح التشغيل قبل أول تفاعل
          });
      }
    } catch (e) {
      console.warn("Audio trigger error:", e);
    }
  }, [getOrCreateAudioContext]);

  // 📡 تسجيل Service Worker والاشتراك التلقائي في Web Push للأدمن عند منح إذن الإشعارات
  useEffect(() => {
    if (!isAuthenticated) return;
    void registerServiceWorker();
    if (
      !pushSubscribedRef.current &&
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted"
    ) {
      pushSubscribedRef.current = true;
      void subscribeToWebPush("admin", false);
    }
  }, [isAuthenticated]);

  // 🔓 مستمع عام صامت لإيقاظ AudioContext وطلب إذن إشعارات النظام بهدوء مع أول تفاعل
  useEffect(() => {
    if (!isAuthenticated) return;

    const wakeAudioAndNotifications = () => {
      try {
        const ctx = getOrCreateAudioContext();
        if (ctx && ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        if (
          !notificationRequestedRef.current &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "default"
        ) {
          notificationRequestedRef.current = true;
          void Notification.requestPermission()
            .then((perm) => {
              if (perm === "granted" && !pushSubscribedRef.current) {
                pushSubscribedRef.current = true;
                void subscribeToWebPush("admin", false);
              }
            })
            .catch(() => {});
        } else if (
          !pushSubscribedRef.current &&
          typeof window !== "undefined" &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          pushSubscribedRef.current = true;
          void subscribeToWebPush("admin", false);
        }
      } catch {
        // تجاوز صامت
      }
    };

    const events: Array<keyof WindowEventMap> = [
      "pointerdown",
      "touchstart",
      "keydown",
      "click",
    ];
    for (const evt of events) {
      window.addEventListener(evt, wakeAudioAndNotifications, { passive: true });
    }
    return () => {
      for (const evt of events) {
        window.removeEventListener(evt, wakeAudioAndNotifications);
      }
    };
  }, [isAuthenticated, getOrCreateAudioContext]);

  // 🔕 تبديل كتم/تشغيل الجرس مع حفظ الاختيار في localStorage وتشغيل نغمة اختبار عند التفعيل
  const handleToggleSound = useCallback(() => {
    const nextEnabled = !soundEnabled;
    setSoundEnabled(nextEnabled);
    try {
      window.localStorage.setItem(SOUND_PREF_KEY, String(nextEnabled));
    } catch {
      // تجاوز صامت
    }
    if (nextEnabled) {
      playLuxuryOrderAlert();
    }
  }, [soundEnabled, playLuxuryOrderAlert]);

  const handleEnableSoundWithTest = useCallback(() => {
    setSoundEnabled(true);
    try {
      window.localStorage.setItem(SOUND_PREF_KEY, "true");
    } catch {
      // تجاوز صامت
    }
    playLuxuryOrderAlert();
  }, [playLuxuryOrderAlert]);

  // 🔁 تكرار الجرس الملكي كل 2.6 ثانية طالما يوجد طلب جديد والصوت مفعّل
  useEffect(() => {
    if (pendingAlertOrders.length === 0 || !soundEnabled) return;

    playLuxuryOrderAlert();
    const alarmTimer = setInterval(() => {
      playLuxuryOrderAlert();
    }, 2600);

    return () => clearInterval(alarmTimer);
  }, [pendingAlertOrders.length, soundEnabled, playLuxuryOrderAlert]);

  // 🔴 عدّاد الأيقونة الرقمي مثل الواتساب (App Badging API)
  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const nav = navigator as BadgeCapableNavigator;
    if (pendingAlertOrders.length > 0) {
      nav.setAppBadge?.(pendingAlertOrders.length)?.catch(() => {});
    } else {
      nav.clearAppBadge?.()?.catch(() => {});
    }
  }, [pendingAlertOrders.length]);

  // 🔴 وميض عنوان التبويب في المتصفح أثناء وجود طلبات بانتظار القبول
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!originalTitleRef.current) {
      originalTitleRef.current = document.title || "لوحة تحكم بادم";
    }

    if (pendingAlertOrders.length === 0) {
      document.title = originalTitleRef.current;
      return;
    }

    let toggle = false;
    const count = pendingAlertOrders.length;
    const titleTimer = setInterval(() => {
      toggle = !toggle;
      document.title = toggle
        ? `🔴 (${count}) طلب جديد! | متجر بادم`
        : `🔔 بانتظار الموافقة (${count}) | بادم`;
    }, 1000);

    return () => {
      clearInterval(titleTimer);
      document.title = originalTitleRef.current;
    };
  }, [pendingAlertOrders.length]);

  // جلب البيانات من السيرفر عبر API الإدارة المحمي
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, customersRes] = await Promise.all([
        fetch("/api/admin/dashboard", { cache: "no-store" }),
        fetch("/api/admin/customers?page=1&pageSize=1", { cache: "no-store" }),
      ]);
      if (res.status === 401 || customersRes.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) throw new Error("Failed to load dashboard");

      const data = await res.json();
      if (Array.isArray(data.categories)) setCategories(data.categories as CategoryItem[]);
      if (Array.isArray(data.products)) setProducts(data.products as ProductItem[]);
      if (Array.isArray(data.banners)) setBanners(data.banners as BannerItem[]);
      if (Array.isArray(data.coupons)) setCoupons(data.coupons as CouponItem[]);
      if (typeof data.ordersTotalCount === "number") {
        setOrdersTotalCount(data.ordersTotalCount);
      }
      if (Array.isArray(data.loyaltyRewards)) setLoyaltyRewards(data.loyaltyRewards as LoyaltyRewardItem[]);
      if (data.pointsPerSar) setPointsPerSar(Number(data.pointsPerSar));

      if (customersRes.ok) {
        const custData = (await customersRes.json().catch(() => ({}))) as {
          stats?: { total?: number };
        };
        if (typeof custData.stats?.total === "number") {
          setCustomersTotalCount(custData.stats.total);
        }
      }

      setOrdersRefreshKey((k) => k + 1);
    } catch (e) {
      console.error("Error fetching admin data:", e);
    } finally {
      setLoading(false);
    }
  }, [router]);

  // مزامنة صامتة لعدّادات لوحة التحكم والإحصائيات دون إظهار شاشة تحميل أو إغلاق النوافذ المفتوحة
  const syncDashboardSilently = useCallback(async () => {
    try {
      const [res, customersRes] = await Promise.all([
        fetch("/api/admin/dashboard", { cache: "no-store" }),
        fetch("/api/admin/customers?page=1&pageSize=1", { cache: "no-store" }),
      ]);
      if (res.status === 401 || customersRes.status === 401) {
        router.replace("/login");
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.categories)) setCategories(data.categories as CategoryItem[]);
        if (Array.isArray(data.products)) setProducts(data.products as ProductItem[]);
        if (Array.isArray(data.banners)) setBanners(data.banners as BannerItem[]);
        if (Array.isArray(data.coupons)) setCoupons(data.coupons as CouponItem[]);
        if (typeof data.ordersTotalCount === "number") {
          setOrdersTotalCount(data.ordersTotalCount);
        }
        if (Array.isArray(data.loyaltyRewards)) setLoyaltyRewards(data.loyaltyRewards as LoyaltyRewardItem[]);
        if (data.pointsPerSar) setPointsPerSar(Number(data.pointsPerSar));
      }
      if (customersRes.ok) {
        const custData = (await customersRes.json().catch(() => ({}))) as {
          stats?: { total?: number };
        };
        if (typeof custData.stats?.total === "number") {
          setCustomersTotalCount(custData.stats.total);
        }
      }
    } catch {
      // تجاوز صامت عند تذبذب الشبكة
    }
  }, [router]);

  // 📡 فحص الطلبات المعلّقة (pending) عبر API الإدارة المحمي
  const checkPendingOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/orders?page=1&pageSize=10&status=pending", {
        cache: "no-store",
      });
      if (res.status === 401) {
        router.replace("/login");
        return;
      }
      if (!res.ok) return;

      const data = await res.json();
      if (typeof data.totalAllOrders === "number") {
        setOrdersTotalCount(data.totalAllOrders);
      }

      if (Array.isArray(data.orders)) {
        const pendingList = (data.orders as AdminOrder[]).filter(
          (o) => !o.status || o.status === "pending"
        );

        const newlyArrived = pendingList.filter((o) => !notifiedOrderIdsRef.current.has(o.id));
        const pendingCountChanged =
          prevPendingCountRef.current !== null && prevPendingCountRef.current !== pendingList.length;
        prevPendingCountRef.current = pendingList.length;

        if (newlyArrived.length > 0) {
          newlyArrived.forEach((o) => notifiedOrderIdsRef.current.add(o.id));

          // إشعار النظام الأصلي عند وصول طلب جديد (يعمل حتى عند تصغير النافذة أو الخمول)
          if (
            typeof window !== "undefined" &&
            "Notification" in window &&
            Notification.permission === "granted"
          ) {
            const first = newlyArrived[0];
            new Notification("🔔 طلب جديد في متجر بادم!", {
              body:
                newlyArrived.length > 1
                  ? `لديك ${newlyArrived.length} طلبات جديدة — آخرها #${first.id} من ${first.customer_name || "عميل جديد"}`
                  : `طلب #${first.id} من ${first.customer_name || "عميل جديد"}`,
              icon: "/icon-192.png",
              tag: "badem-new-order",
            });
          }
        }

        if (newlyArrived.length > 0 || pendingCountChanged) {
          void syncDashboardSilently();
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("badem_admin_orders_sync"));
          }
        }

        // تنظيف المعرّفات المؤقتة للطلبات التي لم تعد معلّقة
        const currentPendingIds = new Set(pendingList.map((o) => o.id));
        dismissedOrderIdsRef.current.forEach((dismissedId) => {
          if (!currentPendingIds.has(dismissedId)) {
            dismissedOrderIdsRef.current.delete(dismissedId);
          }
        });

        const visiblePending = pendingList.filter(
          (o) => !dismissedOrderIdsRef.current.has(o.id)
        );
        setPendingAlertOrders(visiblePending);
      }
    } catch {
      // تجاوز صامت عند تذبذب الشبكة
    }
  }, [router, syncDashboardSilently]);

  // التحديث الأولي الفوري + فحص كل 5 ثوانٍ + استجابة فورية لرسائل Service Worker وعودة التركيز
  useEffect(() => {
    if (!isAuthenticated) return;

    const initialTimer = setTimeout(() => {
      void fetchData();
      void checkPendingOrders();
    }, 0);

    const pollInterval = setInterval(() => {
      void checkPendingOrders();
    }, 5000);

    const silentSyncInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncDashboardSilently();
        window.dispatchEvent(new CustomEvent("badem_admin_orders_sync"));
      }
    }, 20000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
          void audioCtxRef.current.resume().catch(() => {});
        }
        void checkPendingOrders();
        void syncDashboardSilently();
        window.dispatchEvent(new CustomEvent("badem_admin_orders_sync"));
      }
    };

    const handleWindowFocus = () => {
      if (audioCtxRef.current && audioCtxRef.current.state === "suspended") {
        void audioCtxRef.current.resume().catch(() => {});
      }
      void checkPendingOrders();
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "BADEM_NEW_ORDER_PUSH") {
        void checkPendingOrders();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleServiceWorkerMessage);
    }

    return () => {
      clearTimeout(initialTimer);
      clearInterval(pollInterval);
      clearInterval(silentSyncInterval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleServiceWorkerMessage);
      }
    };
  }, [isAuthenticated, fetchData, checkPendingOrders, syncDashboardSilently]);

  // إغلاق نافذة التنبيه مؤقتاً وإيقاف الجرس للطلبات المعروضة حالياً عند الضغط على ✕
  const handleDismissAlertModal = useCallback(() => {
    setPendingAlertOrders((prev) => {
      prev.forEach((o) => dismissedOrderIdsRef.current.add(o.id));
      return [];
    });
    setAcceptOrderError(null);
  }, []);

  // ✅ قبول الطلب: تغيير حالته إلى baking وإزالة التنبيه وإيقاف الصوت
  const handleAcceptPendingOrder = useCallback(async (orderId: string) => {
    setIsAcceptingOrder(true);
    setAcceptOrderError(null);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId, status: "baking" }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "تعذر تحديث حالة الطلب، حاول مرة أخرى.");
      }

      setPendingAlertOrders((prev) => prev.filter((o) => o.id !== orderId));
      setOrdersRefreshKey((k) => k + 1);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "تعذر قبول الطلب، تحقق من الاتصال.";
      setAcceptOrderError(msg);
    } finally {
      setIsAcceptingOrder(false);
    }
  }, []);

  // ✅ قبول جميع الطلبات المعلّقة دفعة واحدة وإيقاف الصوت وتصفير عدّاد الأيقونة
  const handleAcceptAllPendingOrders = useCallback(async () => {
    const targets = [...pendingAlertOrders];
    if (targets.length === 0) return;

    setIsAcceptingAllOrders(true);
    setAcceptOrderError(null);
    try {
      const results = await Promise.allSettled(
        targets.map(async (ord) => {
          const res = await fetch("/api/admin/orders", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: ord.id, status: "baking" }),
          });
          if (!res.ok) {
            throw new Error(ord.id);
          }
          return ord.id;
        })
      );

      const acceptedIds = new Set<string>();
      let failedCount = 0;

      for (const r of results) {
        if (r.status === "fulfilled") {
          acceptedIds.add(r.value);
        } else {
          failedCount += 1;
        }
      }

      if (acceptedIds.size > 0) {
        setPendingAlertOrders((prev) => prev.filter((o) => !acceptedIds.has(o.id)));
        setOrdersRefreshKey((k) => k + 1);
        void syncDashboardSilently();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("badem_admin_orders_sync"));
        }
      }

      if (failedCount === 0) {
        if (typeof navigator !== "undefined") {
          (navigator as BadgeCapableNavigator).clearAppBadge?.()?.catch(() => {});
        }
        showToast(`تم قبول جميع الطلبات (${acceptedIds.size}) وإيقاف الصوت بنجاح ✅`, "success");
      } else if (acceptedIds.size > 0) {
        setAcceptOrderError(`تم قبول ${acceptedIds.size} طلب، وتعذر قبول ${failedCount} طلب.`);
        showToast(`تم قبول ${acceptedIds.size} طلب، وتعذر قبول ${failedCount} طلب.`, "error");
      } else {
        setAcceptOrderError("تعذر قبول الطلبات حالياً، يرجى التحقق من الاتصال والمحاولة مرة أخرى.");
        showToast("تعذر قبول الطلبات حالياً.", "error");
      }
    } finally {
      setIsAcceptingAllOrders(false);
    }
  }, [pendingAlertOrders, syncDashboardSilently, showToast]);

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      // تجاوز صامت
    }
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("badem_admin_auth");
    }
    router.replace("/login");
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.trim().length < 8) {
      setPasswordFeedback({ text: "يجب أن لا تقل كلمة المرور الجديدة عن 8 أحرف.", isError: true });
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setPasswordFeedback({ text: "كلمة المرور الجديدة وتأكيدها غير متطابقتين.", isError: true });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await fetch("/api/admin/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: currentPassword.trim(),
          newPassword: newPassword.trim(),
          confirmPassword: confirmPassword.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; message?: string; error?: string };

      if (!res.ok || !data.success) {
        setPasswordFeedback({ text: data.error || "تعذر تغيير كلمة المرور.", isError: true });
        return;
      }

      setPasswordFeedback({ text: data.message || "تم تغيير كلمة المرور بنجاح ✅", isError: false });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => {
        setIsPasswordModalOpen(false);
        setPasswordFeedback(null);
      }, 1500);
    } catch {
      setPasswordFeedback({ text: "حدث خطأ غير متوقع أثناء الاتصال بالسيرفر.", isError: true });
    } finally {
      setIsChangingPassword(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#FAF5ED] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#4A0E17]" />
      </div>
    );
  }

  const navTabs: Array<{
    id: AdminTab;
    label: string;
    count?: number;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: "orders", label: "الطلبات", count: ordersTotalCount, icon: ShoppingBag },
    { id: "customers", label: "العملاء والمشتركون (VIP)", count: customersTotalCount, icon: Users },
    { id: "categories", label: "الأقسام", count: categories.length, icon: Layers },
    { id: "products", label: "المنتجات", count: products.length, icon: Package },
    { id: "banners", label: "العروض والبانرات", count: banners.length, icon: ImageIcon },
    { id: "coupons", label: "الكوبونات والأمان", count: coupons.length, icon: Tag },
    { id: "loyalty", label: "نقاط المكافآت", count: loyaltyRewards.length, icon: Medal },
    { id: "box_settings", label: "خدمة البوكسات", icon: PackagePlus },
    { id: "reviews", label: "التعليقات والتقييمات", icon: MessageSquare },
  ];

  const activeTabMeta = navTabs.find((t) => t.id === activeTab) || navTabs[0];

  const openPasswordModal = () => {
    setPasswordFeedback(null);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setIsMobileDrawerOpen(false);
    setIsPasswordModalOpen(true);
  };

  const renderSidebarInner = (isDrawer = false) => (
    <div className="flex flex-col h-full">
      {/* هوية متجر بادم */}
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-11 h-11 rounded-2xl bg-[#4A0E17] border border-[#E5C058]/60 overflow-hidden shrink-0 shadow-md">
            <Image
              src="/icon-192.png"
              alt="BADEM"
              fill
              sizes="44px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] tracking-[0.2em] text-[#E5C058] font-black uppercase block truncate">
              BADEM MASTER CONTROL
            </span>
            <h1 className="text-sm font-black text-white truncate">متجر بادَم</h1>
            <span className="text-[10px] font-mono text-stone-300/80 block truncate">
              bademsa.com
            </span>
          </div>
        </div>

        {isDrawer && (
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(false)}
            aria-label="إغلاق القائمة"
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* التبويبات الـ 9 كاملة بدون أي قص */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 no-scrollbar">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (isDrawer) setIsMobileDrawerOpen(false);
              }}
              className={`w-full px-3.5 py-2.5 rounded-2xl text-xs font-black transition-all flex items-center justify-between gap-2 cursor-pointer text-right relative ${
                isActive
                  ? "bg-[#4A0E17] text-[#E5C058] border border-[#E5C058]/40 shadow-md"
                  : "text-stone-200/85 hover:bg-white/8 hover:text-white border border-transparent"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-[#E5C058]" : "text-stone-400"}`} />
                <span className="truncate">{tab.label}</span>
              </div>
              {tab.count !== undefined && (
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-mono font-black tabular-nums shrink-0 ${
                    isActive
                      ? "bg-[#E5C058] text-[#32060B]"
                      : "bg-white/10 text-stone-200"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* أزرار التحكم أسفل القائمة الجانبية */}
      <div className="p-3.5 border-t border-white/10 space-y-2 bg-black/20">
        <button
          type="button"
          onClick={handleToggleSound}
          title={soundEnabled ? "اضغط لكتم جرس التنبيهات" : "اضغط لتفعيل جرس التنبيهات وتجربة النغمة"}
          className={`w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-black cursor-pointer active:scale-[0.98] transition border ${
            soundEnabled
              ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30"
              : "bg-white/10 text-stone-300 border-white/15 hover:bg-white/20"
          }`}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          <span>{soundEnabled ? "الجرس مفعّل" : "الجرس مكتوم"}</span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={openPasswordModal}
            className="flex items-center justify-center gap-1.5 bg-white/10 text-[#E5C058] px-3 py-2 rounded-xl text-[11px] font-bold cursor-pointer hover:bg-white/20 active:scale-95 transition"
            title="تغيير كلمة مرور الإدارة"
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span>كلمة المرور</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 bg-rose-600 text-white px-3 py-2 rounded-xl text-[11px] font-bold cursor-pointer hover:bg-rose-700 active:scale-95 transition"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>خروج</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF5ED] text-[#2D2321] font-sans select-none flex flex-col lg:flex-row">
      {/* القائمة الجانبية الثابتة على اليمين (شاشات lg فأعلى) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 lg:right-0 bg-[#32060B] text-white border-l border-[#C59B27]/25 shadow-2xl z-30">
        {renderSidebarInner(false)}
      </aside>

      {/* الشريط العلوي المدمج للجوال والتابلت (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#32060B] text-white border-b border-[#C59B27]/30 px-4 py-3 shadow-lg flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setIsMobileDrawerOpen(true)}
            aria-label="فتح قائمة لوحة التحكم"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-[#E5C058]/30 flex items-center justify-center text-[#E5C058] cursor-pointer active:scale-95 transition shrink-0"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <span className="text-[9px] font-mono text-[#E5C058] font-bold block leading-tight">
              BADEM • bademsa.com
            </span>
            <span className="text-sm font-black text-white truncate block">
              {activeTabMeta.label}
              {activeTabMeta.count !== undefined ? ` (${activeTabMeta.count})` : ""}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? "الجرس مفعّل — اضغط للكتم" : "الجرس مكتوم — اضغط للتفعيل"}
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 transition border ${
              soundEnabled
                ? "bg-emerald-500/20 text-emerald-200 border-emerald-400/40"
                : "bg-white/10 text-stone-300 border-white/15"
            }`}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              void fetchData();
              void checkPendingOrders();
            }}
            disabled={loading}
            aria-label="تحديث البيانات"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer active:scale-95 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* القائمة الجانبية المنسدلة (Drawer) للجوال والتابلت */}
      {isMobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setIsMobileDrawerOpen(false)}
          />
          <aside className="relative mr-0 ml-auto w-72 max-w-[85vw] h-full bg-[#32060B] text-white border-l border-[#C59B27]/30 shadow-2xl z-10">
            {renderSidebarInner(true)}
          </aside>
        </div>
      )}

      {/* منطقة المحتوى الرئيسية */}
      <div className="flex-1 lg:mr-72 min-w-0">
        <div className="max-w-6xl mx-auto p-4 md:p-6 lg:p-8 pb-24 space-y-6">
          {/* شريط العنوان السريع على شاشات الكمبيوتر */}
          <div className="hidden lg:flex items-center justify-between gap-4 bg-white px-5 py-4 rounded-2xl border border-stone-200/90 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#4A0E17] text-[#E5C058] flex items-center justify-center shrink-0">
                <activeTabMeta.icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-[#4A0E17] truncate">
                  {activeTabMeta.label}
                  {activeTabMeta.count !== undefined && (
                    <span className="mr-2 text-xs font-mono font-black bg-[#FAF5ED] text-[#4A0E17] border border-[#C59B27]/40 px-2.5 py-0.5 rounded-lg tabular-nums">
                      {activeTabMeta.count}
                    </span>
                  )}
                </h2>
                <p className="text-[11px] text-stone-500 font-bold">
                  لوحة تحكم متجر بادَم وقواعد البيانات
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                void fetchData();
                void checkPendingOrders();
              }}
              disabled={loading}
              className="flex items-center gap-2 bg-[#4A0E17] hover:bg-[#36070E] text-white px-4 py-2.5 rounded-xl text-xs font-black cursor-pointer active:scale-95 transition shadow-xs disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 text-[#E5C058] ${loading ? "animate-spin" : ""}`} />
              <span>تحديث البيانات</span>
            </button>
          </div>

          {/* استدعاء التبويبات المستقلة */}
          <main>
            {activeTab === "orders" && (
              <OrdersManager
                products={products}
                productsCount={products.length}
                couponsCount={coupons.length}
                refreshKey={ordersRefreshKey}
                onTotalCountChange={setOrdersTotalCount}
                fetchData={fetchData}
              />
            )}

            {activeTab === "customers" && <CustomersManager />}

            {activeTab === "categories" && (
              <CategoriesManager categories={categories} fetchData={fetchData} />
            )}

            {activeTab === "products" && (
              <ProductsManager
                products={products}
                categories={categories}
                fetchData={fetchData}
                setProducts={setProducts}
              />
            )}

            {activeTab === "banners" && (
              <BannersManager banners={banners} categories={categories} fetchData={fetchData} />
            )}

            {activeTab === "coupons" && <CouponsManager coupons={coupons} fetchData={fetchData} />}

            {activeTab === "loyalty" && (
              <LoyaltyManager
                loyaltyRewards={loyaltyRewards}
                pointsPerSar={pointsPerSar}
                setPointsPerSar={setPointsPerSar}
                fetchData={fetchData}
              />
            )}

            {activeTab === "box_settings" && (
              <div className="pt-2">
                <BoxBuilderSettings />
              </div>
            )}

            {activeTab === "reviews" && (
              <div className="pt-2">
                <ReviewsManager />
              </div>
            )}
          </main>
        </div>
      </div>

      {/* 🔔 نافذة التنبيه المستمر للطلبات الجديدة (تظهر فوق أي تبويب) */}
      <NewOrderAlertModal
        orders={pendingAlertOrders}
        isAccepting={isAcceptingOrder}
        isAcceptingAll={isAcceptingAllOrders}
        acceptError={acceptOrderError}
        isAudioUnlocked={soundEnabled}
        onUnlockAudio={handleEnableSoundWithTest}
        onAccept={handleAcceptPendingOrder}
        onAcceptAll={handleAcceptAllPendingOrders}
        onDismiss={handleDismissAlertModal}
      />

      {/* 🔐 نافذة تغيير كلمة مرور الإدارة */}
      {isPasswordModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsPasswordModalOpen(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl border border-[#4A0E17]/20 space-y-4 text-[#2D2321]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-2xl bg-[#4A0E17] text-[#E5C058] flex items-center justify-center">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-[#4A0E17]">تغيير كلمة مرور الإدارة</h3>
                  <p className="text-[10px] text-stone-400">
                    تشفير آمن بـ scrypt وتحديث فوري في قاعدة البيانات
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(false)}
                className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-3 text-right">
              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">كلمة المرور الحالية:</label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#FAF5ED] border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">
                  كلمة المرور الجديدة (8 أحرف على الأقل):
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#FAF5ED] border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1">تأكيد كلمة المرور الجديدة:</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#FAF5ED] border border-stone-200 rounded-xl px-3.5 py-2.5 text-xs font-bold focus:outline-hidden focus:border-[#4A0E17]"
                />
              </div>

              {passwordFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
                    passwordFeedback.isError
                      ? "bg-rose-50 border-rose-200 text-rose-800"
                      : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  }`}
                >
                  {passwordFeedback.isError ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span>{passwordFeedback.text}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsPasswordModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isChangingPassword}
                  className="px-5 py-2 rounded-xl bg-[#4A0E17] hover:bg-[#36070E] text-white text-xs font-black shadow-md flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isChangingPassword ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <KeyRound className="w-3.5 h-3.5 text-[#E5C058]" />
                  )}
                  <span>{isChangingPassword ? "جاري الحفظ..." : "حفظ كلمة المرور"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}