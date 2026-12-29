"use client";

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo,
} from "react";
import {
  CheckCircle2,
  AlertCircle,
  Info,
  X,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";

export type AdminToastType = "success" | "error" | "info";

interface AdminToastItem {
  id: string;
  message: string;
  type: AdminToastType;
}

export interface ConfirmActionOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "danger" | "primary";
}

interface PendingConfirm {
  options: ConfirmActionOptions;
  resolve: (confirmed: boolean) => void;
}

interface AdminFeedbackContextValue {
  showToast: (message: string, type?: AdminToastType) => void;
  confirmAction: (options: ConfirmActionOptions) => Promise<boolean>;
}

const AdminFeedbackContext = createContext<AdminFeedbackContextValue | null>(null);

const TOAST_DURATION_MS = 4000;

export function AdminFeedbackProvider({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [toasts, setToasts] = useState<AdminToastItem[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);

  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const pendingConfirmRef = useRef<PendingConfirm | null>(null);
  const toastCounterRef = useRef<number>(0);

  const dismissToast = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: AdminToastType = "info") => {
      toastCounterRef.current += 1;
      const id = `admin-toast-${Date.now()}-${toastCounterRef.current}`;

      setToasts((prev) => [...prev, { id, message, type }]);

      const timer = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, TOAST_DURATION_MS);

      timersRef.current.set(id, timer);
    },
    []
  );

  const closeConfirm = useCallback((confirmed: boolean) => {
    const current = pendingConfirmRef.current;
    if (!current) return;
    pendingConfirmRef.current = null;
    setPendingConfirm(null);
    current.resolve(confirmed);
  }, []);

  const confirmAction = useCallback((options: ConfirmActionOptions): Promise<boolean> => {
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

  // إغلاق نافذة التأكيد بمفتاح Escape
  useEffect(() => {
    if (!pendingConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeConfirm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [pendingConfirm, closeConfirm]);

  // تنظيف المؤقتات وأي تأكيد معلق عند إزالة المزوّد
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

  const contextValue = useMemo<AdminFeedbackContextValue>(
    () => ({ showToast, confirmAction }),
    [showToast, confirmAction]
  );

  const isDanger = (pendingConfirm?.options.variant ?? "danger") === "danger";

  return (
    <AdminFeedbackContext.Provider value={contextValue}>
      {children}

      {/* 🔔 إشعارات Toast عائمة أعلى اليسار (متوافقة مع RTL) */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          aria-atomic="false"
          className="fixed top-4 left-4 z-[90] flex flex-col gap-2.5 w-[min(22rem,calc(100vw-2rem))] pointer-events-none"
        >
          {toasts.map((toast) => {
            const isSuccess = toast.type === "success";
            const isError = toast.type === "error";

            const barColor = isSuccess
              ? "bg-emerald-500"
              : isError
              ? "bg-rose-600"
              : "bg-[#C59B27]";

            const iconBg = isSuccess
              ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
              : isError
              ? "bg-rose-50 text-rose-700 border-rose-200/80"
              : "bg-amber-50 text-[#9A7412] border-[#C59B27]/40";

            return (
              <div
                key={toast.id}
                role="status"
                className="pointer-events-auto relative overflow-hidden bg-white text-[#2D2321] rounded-2xl border border-stone-200/90 shadow-xl flex items-start gap-3 p-3.5 pr-4 animate-in fade-in slide-in-from-top-2 duration-200"
              >
                {/* شريط لوني جانبي على اليمين */}
                <span className={`absolute inset-y-0 right-0 w-1.5 ${barColor}`} />

                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${iconBg}`}
                >
                  {isSuccess ? (
                    <CheckCircle2 className="w-4 h-4" />
                  ) : isError ? (
                    <AlertCircle className="w-4 h-4" />
                  ) : (
                    <Info className="w-4 h-4" />
                  )}
                </div>

                <p className="flex-1 text-xs font-bold leading-relaxed text-stone-800 pt-1 break-words">
                  {toast.message}
                </p>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="إغلاق الإشعار"
                  className="w-7 h-7 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 flex items-center justify-center cursor-pointer transition shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* 🛡️ نافذة التأكيد الاحترافية بوسط الشاشة */}
      {pendingConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-title"
          aria-describedby="admin-confirm-message"
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => closeConfirm(false)}
        >
          <div
            className="bg-white w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-stone-200/90 text-[#2D2321] animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* الترويسة */}
            <div
              className={`px-5 py-4 text-white flex items-center justify-between gap-3 border-b ${
                isDanger
                  ? "bg-gradient-to-l from-rose-900 via-rose-800 to-rose-700 border-rose-500/30"
                  : "bg-gradient-to-l from-[#32060B] via-[#4A0E17] to-[#5E1420] border-[#C59B27]/40"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    isDanger
                      ? "bg-white/10 border-rose-200/30 text-rose-100"
                      : "bg-white/10 border-[#E5C058]/40 text-[#E5C058]"
                  }`}
                >
                  {isDanger ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                </div>
                <h3 id="admin-confirm-title" className="text-sm font-black text-white truncate">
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

            {/* المحتوى */}
            <div className="p-5 space-y-5">
              <p
                id="admin-confirm-message"
                className="text-xs sm:text-sm font-bold text-stone-700 leading-relaxed"
              >
                {pendingConfirm.options.message}
              </p>

              {/* الأزرار */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => closeConfirm(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-bold cursor-pointer active:scale-95 transition"
                >
                  {pendingConfirm.options.cancelText || "إلغاء"}
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => closeConfirm(true)}
                  className={`px-5 py-2.5 rounded-xl text-white text-xs font-black shadow-sm cursor-pointer active:scale-95 transition ${
                    isDanger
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
    </AdminFeedbackContext.Provider>
  );
}

export function useAdminFeedback(): AdminFeedbackContextValue {
  const ctx = useContext(AdminFeedbackContext);
  if (!ctx) {
    throw new Error("useAdminFeedback must be used within an AdminFeedbackProvider");
  }
  return ctx;
}
