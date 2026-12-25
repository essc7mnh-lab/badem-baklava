"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { CartItem } from "@/types";
import { useUser } from "@/context/UserContext";

export interface FlyingItem {
  id: string;
  image: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

interface CartContextType {
  cart: CartItem[];
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  addToCart: (item: Omit<CartItem, "quantity">, clickEvent?: React.MouseEvent) => void;
  flyingItems: FlyingItem[];
  isCartBouncing: boolean;
  updateQuantity: (index: number, delta: number) => void;
  removeFromCart: (index: number) => void;
  clearCart: () => void;
  totalItemsCount: number;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  deliveryFee: number;
  totalAmount: number;
  couponCode: string;
  couponMessage: { text: string; isError: boolean } | null;
  applyCoupon: (code: string, phoneOverride?: string) => Promise<void>;
  removeCoupon: () => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const CART_STORAGE_KEY = "badem_cart_items";

export const CartProvider = ({ children }: { children: React.ReactNode }) => {
  const { userPhone } = useUser();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartLoaded, setIsCartLoaded] = useState(false);
  const [flyingItems, setFlyingItems] = useState<FlyingItem[]>([]);
  const [isCartBouncing, setIsCartBouncing] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // حالات الكوبون
  const [rawDiscountPercent, setRawDiscountPercent] = useState(0);
  const [couponCode, setCouponCode] = useState("");
  const [couponMinAmount, setCouponMinAmount] = useState<number | null>(null);
  const [rawCouponMessage, setRawCouponMessage] = useState<{ text: string; isError: boolean } | null>(null);

  // مؤقتات الحركات لمنع تسرب الذاكرة (Set يتم تنظيفه تلقائياً بعد انتهاء كل مؤقت)
  const animationTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = animationTimers.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  // 1. استرجاع السلة وتنقيتها بأمان
  useEffect(() => {
    const initTimer = setTimeout(() => {
      try {
        if (typeof window !== "undefined") {
          const savedCart = localStorage.getItem(CART_STORAGE_KEY);
          if (savedCart) {
            const parsed = JSON.parse(savedCart);
            if (Array.isArray(parsed)) {
              // تنقية العناصر وضمان سلامة البيانات
              const sanitized: CartItem[] = parsed
                .filter((item) => item && item.id)
                .map((item) => ({
                  ...item,
                  price: Math.max(0, Number(item.price) || 0),
                  quantity: Math.max(1, Math.min(99, Number(item.quantity) || 1)),
                }));
              setCart(sanitized);
            }
          }
        }
      } catch (e) {
        console.warn("Failed to load cart from localStorage:", e);
      } finally {
        setIsCartLoaded(true);
      }
    }, 0);

    return () => clearTimeout(initTimer);
  }, []);

  // 2. حفظ السلة تلقائياً عند التعديل
  useEffect(() => {
    if (isCartLoaded && typeof window !== "undefined") {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      } catch (e) {
        console.warn("Failed to persist cart to localStorage:", e);
      }
    }
  }, [cart, isCartLoaded]);

  // الحسابات المالية المجمعة
  const subtotal = useMemo(() => {
    return cart.reduce((acc, item) => {
      const price = Number(item.price) || 0;
      const qty = Number(item.quantity) || 1;
      return acc + price * qty;
    }, 0);
  }, [cart]);

  const totalItemsCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + (Number(item.quantity) || 1), 0);
  }, [cart]);

  // 3. حالة الكوبون المشتقة تلقائياً
  const isCouponBelowMin = Boolean(
    couponCode && couponMinAmount !== null && subtotal < couponMinAmount
  );

  const discountPercent = isCouponBelowMin ? 0 : rawDiscountPercent;

  const couponMessage = useMemo(() => {
    if (isCouponBelowMin && couponMinAmount !== null) {
      return {
        text: `⚠️ تم إلغاء الكوبون لأن قيمة السلة أصبحت أقل من الحد الأدنى (${couponMinAmount} ر.س)`,
        isError: true,
      };
    }
    return rawCouponMessage;
  }, [isCouponBelowMin, couponMinAmount, rawCouponMessage]);

  const discountAmount = useMemo(() => {
    return Number(((subtotal * discountPercent) / 100).toFixed(2));
  }, [subtotal, discountPercent]);

  // 🚚 توحيد رسوم التوصيل التقديرية مع الفاتورة المعتمدة (35 ر.س)
  const deliveryFee = useMemo(() => {
    return cart.length > 0 ? 35 : 0;
  }, [cart.length]);

  const totalAmount = useMemo(() => {
    return Math.max(0, subtotal - discountAmount + deliveryFee);
  }, [subtotal, discountAmount, deliveryFee]);

  // تشغيل حركة طيران المنتج
  const triggerFlyAnimation = useCallback((image: string, event?: React.MouseEvent) => {
    if (typeof window === "undefined") return;

    let startX = window.innerWidth / 2;
    let startY = window.innerHeight / 2;

    if (event?.clientX && event?.clientY) {
      startX = event.clientX;
      startY = event.clientY;
    }

    const isDesktop = window.innerWidth >= 768;
    const targetEl = isDesktop
      ? document.getElementById("cart-target-desktop")
      : document.getElementById("cart-target-mobile");

    let endX = window.innerWidth / 2;
    let endY = isDesktop ? 40 : window.innerHeight - 50;

    if (targetEl) {
      const rect = targetEl.getBoundingClientRect();
      endX = rect.left + rect.width / 2;
      endY = rect.top + rect.height / 2;
    }

    const newFlyingItem: FlyingItem = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      image,
      startX,
      startY,
      endX,
      endY,
    };

    setFlyingItems((prev) => [...prev, newFlyingItem]);

    const flyTimer = setTimeout(() => {
      animationTimers.current.delete(flyTimer);
      setFlyingItems((prev) => prev.filter((i) => i.id !== newFlyingItem.id));
      setIsCartBouncing(true);

      const bounceTimer = setTimeout(() => {
        animationTimers.current.delete(bounceTimer);
        setIsCartBouncing(false);
      }, 350);

      animationTimers.current.add(bounceTimer);
    }, 430);

    animationTimers.current.add(flyTimer);
  }, []);

  // إضافة صنف للسلة بذكاء وحماية سقف الكميات
  const addToCart = useCallback(
    (newItem: Omit<CartItem, "quantity">, clickEvent?: React.MouseEvent) => {
      triggerFlyAnimation(newItem.image || "/placeholder-baklava.svg", clickEvent);

      setCart((prevCart) => {
        const existingIndex = prevCart.findIndex(
          (item) => item.id === newItem.id && item.portionNote === newItem.portionNote
        );

        if (existingIndex > -1) {
          const updated = [...prevCart];
          const nextQty = Math.min(99, updated[existingIndex].quantity + 1);
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: nextQty,
          };
          return updated;
        }

        return [...prevCart, { ...newItem, quantity: 1 }];
      });
    },
    [triggerFlyAnimation]
  );

  // تحديث كمية صنف (مع الحفاظ على سقف منطقي)
  const updateQuantity = useCallback((index: number, delta: number) => {
    setCart((prevCart) => {
      if (!prevCart[index]) return prevCart;

      const currentQty = prevCart[index].quantity;
      const newQty = currentQty + delta;

      if (newQty <= 0) {
        return prevCart.filter((_, i) => i !== index);
      }

      const updated = [...prevCart];
      updated[index] = {
        ...updated[index],
        quantity: Math.min(99, newQty),
      };
      return updated;
    });
  }, []);

  // حذف صنف
  const removeFromCart = useCallback((index: number) => {
    setCart((prevCart) => prevCart.filter((_, i) => i !== index));
  }, []);

  // تفريغ السلة بالكامل
  const clearCart = useCallback(() => {
    setCart([]);
    setRawDiscountPercent(0);
    setCouponCode("");
    setCouponMinAmount(null);
    setRawCouponMessage(null);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(CART_STORAGE_KEY);
      } catch {
        // تجاهل
      }
    }
  }, []);

  // مسح الكوبون يدوياً
  const removeCoupon = useCallback(() => {
    setCouponCode("");
    setRawDiscountPercent(0);
    setCouponMinAmount(null);
    setRawCouponMessage(null);
  }, []);

  // فحص وتطبيق الكوبون عبر السيرفر (بدون كشف جدول coupons للمتصفح)
  const applyCoupon = useCallback(
    async (code: string, phoneOverride?: string) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;

      const phoneToSend = (phoneOverride ?? userPhone).trim();

      try {
        const res = await fetch("/api/coupons/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: cleanCode,
            subtotal,
            ...(phoneToSend ? { phone: phoneToSend } : {}),
          }),
        });

        const data = await res.json();

        if (!res.ok || !data.valid) {
          setCouponCode("");
          setRawDiscountPercent(0);
          setCouponMinAmount(null);
          setRawCouponMessage({
            text: data.message || "كود الخصم غير صالح أو تم إيقافه ❌",
            isError: true,
          });
          return;
        }

        const minOrder = Number(data.min_order_amount) || 0;
        setCouponCode(String(data.code || cleanCode).trim().toUpperCase());
        setCouponMinAmount(minOrder > 0 ? minOrder : null);
        setRawDiscountPercent(Number(data.discount_percent) || 0);
        setRawCouponMessage({
          text: data.message || `تم تطبيق خصم ${data.discount_percent}% بنجاح!`,
          isError: false,
        });
      } catch (err) {
        console.error("Coupon verification error:", err);
        setCouponCode("");
        setRawDiscountPercent(0);
        setCouponMinAmount(null);
        setRawCouponMessage({ text: "تعذر التحقق من كود الخصم حالياً", isError: true });
      }
    },
    [subtotal, userPhone]
  );

  const contextValue = useMemo(
    () => ({
      cart,
      isCartOpen,
      setIsCartOpen,
      addToCart,
      flyingItems,
      isCartBouncing,
      updateQuantity,
      removeFromCart,
      clearCart,
      totalItemsCount,
      subtotal,
      discountPercent,
      discountAmount,
      deliveryFee,
      totalAmount,
      couponCode,
      couponMessage,
      applyCoupon,
      removeCoupon,
    }),
    [
      cart,
      isCartOpen,
      addToCart,
      flyingItems,
      isCartBouncing,
      updateQuantity,
      removeFromCart,
      clearCart,
      totalItemsCount,
      subtotal,
      discountPercent,
      discountAmount,
      deliveryFee,
      totalAmount,
      couponCode,
      couponMessage,
      applyCoupon,
      removeCoupon,
    ]
  );

  return <CartContext.Provider value={contextValue}>{children}</CartContext.Provider>;
};

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
};