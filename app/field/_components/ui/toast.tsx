"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type Tone = "success" | "info" | "warning" | "error";

interface Toast {
  id: number;
  title: string;
  description?: string;
  tone: Tone;
}

const TONE_COLOR: Record<Tone, string> = {
  success: "var(--color-done)",
  info: "var(--cyan)",
  warning: "var(--color-high)",
  error: "var(--color-critical)",
};

const ToastContext = createContext<((toast: Omit<Toast, "id">) => void) | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const show = useCallback((toast: Omit<Toast, "id">) => {
    const id = nextId.current++;
    setToasts((current) => [...current.slice(-2), { ...toast, id }]);
    window.setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 3800);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4.5rem)] z-50 mx-auto flex max-w-md flex-col gap-2 px-4"
      >
        {toasts.map((toast) => (
          <div key={toast.id} role="status" className="toast-enter glass-float pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3">
            <span aria-hidden className="status-dot mt-1.5 shrink-0" style={{ ["--dot" as string]: TONE_COLOR[toast.tone] }} />
            <span>
              <span className="block text-sm font-bold">{toast.title}</span>
              {toast.description && <span className="block text-xs leading-relaxed text-muted">{toast.description}</span>}
            </span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast trebuie folosit în interiorul ToastProvider");
  return show;
}
