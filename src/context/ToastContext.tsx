"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
  ReactNode,
} from "react";
import {
  CheckCircle2,
  Heart,
  AlertCircle,
  Info,
  X,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";

export type ToastType = "success" | "favorite" | "error" | "info";

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

export interface ConfirmModalOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
}

interface PendingConfirm {
  options: ConfirmModalOptions;
  resolve: (confirmed: boolean) => void;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType) => void;
  confirmAction: (options: ConfirmModalOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const TOAST_DURATION_MS = 4000;

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingConfirmRef = useRef<PendingConfirm | null>(null);

  // تنظيف كافة المؤقتات وأي نافذة تأكيد معلّقة عند تفريغ المزوّد
  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      if (pendingConfirmRef.current) {
        pendingConfirmRef.current.resolve(false);
        pendingConfirmRef.current = null;
      }
    };
  }, []);

  const removeToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

      setToasts((prev) => {
        // حصر الإشعارات بحد أقصى 3 في نفس الوقت لمنع حجب الشاشة
        const currentToasts = prev.length >= 3 ? prev.slice(prev.length - 2) : prev;
        return [...currentToasts, { id, message, type }];
      });

      const timer = setTimeout(() => {
        removeToast(id);
      }, TOAST_DURATION_MS);

      timersRef.current.set(id, timer);
    },
    [removeToast]
  );

  const closeConfirm = useCallback((confirmed: boolean) => {
    const current = pendingConfirmRef.current;
    if (!current) return;
    pendingConfirmRef.current = null;
    setPendingConfirm(null);
    current.resolve(confirmed);
  }, []);

  const confirmAction = useCallback((options: ConfirmModalOptions): Promise<boolean> => {
    if (pendingConfirmRef.current) {
      pendingConfirmRef.current.resolve(false);
      pendingConfirmRef.current = null;
    }

    return new Promise<boolean>((resolve) => {
      const next: PendingConfirm = { options, resolve };
      pendingConfirmRef.current = next;
      setPendingConfirm(next);
    });
  }, []);

  // إغلاق نافذة التأكيد بزر Escape دون إغلاق النوافذ الخلفية
  useEffect(() => {
    if (!pendingConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        closeConfirm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [pendingConfirm, closeConfirm]);

  const contextValue = useMemo(
    () => ({ showToast, confirmAction }),
    [showToast, confirmAction]
  );

  const isDangerConfirm = (pendingConfirm?.options.variant ?? "primary") === "danger";

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {/* شريط الإشعارات العائم بهوية بادم الهندسية */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[999999] flex flex-col gap-2.5 w-[92%] max-w-sm pointer-events-none select-none"
      >
        {toasts.map((t) => {
          const isSuccess = t.type === "success";
          const isFavorite = t.type === "favorite";
          const isError = t.type === "error";

          const barColor = isSuccess
            ? "bg-emerald-500"
            : isError
            ? "bg-rose-600"
            : isFavorite
            ? "bg-rose-500"
            : "bg-[#C59B27]";

          const iconWrap = isSuccess
            ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
            : isError
            ? "bg-rose-50 text-rose-700 border-rose-200/80"
            : isFavorite
            ? "bg-rose-50 text-rose-600 border-rose-200/80"
            : "bg-amber-50 text-[#9A7412] border-[#C59B27]/40";

          return (
            <div
              key={t.id}
              role="status"
              className="pointer-events-auto relative overflow-hidden bg-white text-[#2D2321] border border-stone-200/90 shadow-[0_12px_30px_rgba(50,6,11,0.18)] rounded-2xl p-3.5 pr-4 flex items-start justify-between gap-3 animate-in fade-in slide-in-from-top-3 duration-200"
            >
              {/* شريط لوني جانبي */}
              <span className={`absolute inset-y-0 right-0 w-1.5 ${barColor}`} />

              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconWrap}`}
                >
                  {isSuccess && <CheckCircle2 className="w-4 h-4" />}
                  {isFavorite && <Heart className="w-4 h-4 fill-rose-500" />}
                  {isError && <AlertCircle className="w-4 h-4" />}
                  {!isSuccess && !isFavorite && !isError && <Info className="w-4 h-4" />}
                </div>

                <span className="text-xs font-bold leading-relaxed text-stone-800 pt-1 break-words whitespace-pre-line">
                  {t.message}
                </span>
              </div>

              <button
                type="button"
                onClick={() => removeToast(t.id)}
                aria-label="إغلاق التنبيه"
                className="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 active:scale-90 flex items-center justify-center transition shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* نافذة التأكيد الفاخرة بهوية بادم للعميل */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="badem-confirm-title"
          aria-describedby="badem-confirm-message"
          className="fixed inset-0 z-[999998] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150 select-none"
          onClick={() => closeConfirm(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-[#C59B27]/40 text-[#2D2321] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* الترويسة العنابية المتدرجة بلمسة ذهبية */}
            <div className="bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] text-white px-5 py-4 border-b border-[#C59B27]/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-white/10 border border-[#E5C058]/40 text-[#E5C058] flex items-center justify-center shrink-0">
                  {isDangerConfirm ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                </div>
                <h3 id="badem-confirm-title" className="text-sm font-black text-white truncate">
                  {pendingConfirm.options.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => closeConfirm(false)}
                aria-label="إغلاق"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* المحتوى والأزرار متساوية الارتفاع */}
            <div className="p-5 bg-[#FAF5ED]/40 space-y-5">
              <p
                id="badem-confirm-message"
                className="text-xs sm:text-sm font-bold text-stone-700 leading-relaxed whitespace-pre-line"
              >
                {pendingConfirm.options.message}
              </p>

              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-stone-200/70">
                <button
                  type="button"
                  onClick={() => closeConfirm(false)}
                  className="h-10 px-4 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold cursor-pointer active:scale-95 transition flex items-center justify-center"
                >
                  {pendingConfirm.options.cancelText || "إلغاء"}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => closeConfirm(true)}
                  className={`h-10 px-4 rounded-xl text-white text-xs font-black shadow-sm cursor-pointer active:scale-95 transition flex items-center justify-center ${
                    isDangerConfirm
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#4A0E17] hover:bg-[#32060B]"
                  }`}
                >
                  {pendingConfirm.options.confirmText || "تأكيد"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};
