"use client";
// Usage:
//   1. Wrap the page once: <ToastProvider>...</ToastProvider>
//   2. In any client component below it:
//        const toast = useToast();
//        toast({ tone: "success", title: "Payment confirmed" });
// Toasts close themselves after 5 seconds or when the close button is pressed.
// Figma has no Toast component (logged in docs/DESIGN-GAPS.md). It reuses the Alert
// Banner look (2024:78) on a surface card with shadow md, and the Figma motion rule
// "toast 200 ms in, fade + 8 px rise".
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../Icon/Icon";
import styles from "./Toast.module.css";

export type ToastTone = "info" | "success" | "warning" | "danger";

type ToastMessage = { id: number; tone: ToastTone; title: string; body?: string };

type ShowToast = (toast: Omit<ToastMessage, "id">) => void;

const ToastContext = createContext<ShowToast | null>(null);

const ICONS: Record<ToastTone, IconName> = {
  info: "shield",
  success: "check",
  warning: "alert",
  danger: "alert",
};

const DURATION_MS = 5000;
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const show = useCallback<ShowToast>(
    (toast) => {
      const id = nextId++;
      setToasts((current) => [...current, { ...toast, id }]);
      setTimeout(() => dismiss(id), DURATION_MS);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* aria-live makes screen readers read each new toast aloud. */}
      <div className={styles.region} aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`${styles.toast} ${styles[toast.tone]}`}>
            <span className={styles.icon}>
              <Icon name={ICONS[toast.tone]} size={20} />
            </span>
            <div className={styles.text}>
              <p className={styles.title}>{toast.title}</p>
              {toast.body && <p className={styles.body}>{toast.body}</p>}
            </div>
            <button
              type="button"
              className={styles.close}
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>.");
  return show;
}
