"use client";

import { useEffect, useRef, type ReactNode } from "react";

// GlassModal și GlassDrawer pe <dialog> nativ: focus prins în dialog, Escape închide,
// fundalul devine inert, fără bibliotecă. Drawer-ul urcă de jos (potrivit pentru telefon).

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  variant?: "modal" | "drawer";
}

function GlassDialog({ open, onClose, title, children, variant = "modal" }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose(); // click pe fundal
      }}
      aria-label={title}
      className={`glass-dialog glass-dialog--${variant}`}
    >
      <div className="glass-modal rounded-[28px] p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-sign text-2xl font-extrabold leading-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Închide" className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5 text-lg">
            ×
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </dialog>
  );
}

export function GlassModal(props: Omit<DialogProps, "variant">) {
  return <GlassDialog {...props} variant="modal" />;
}

export function GlassDrawer(props: Omit<DialogProps, "variant">) {
  return <GlassDialog {...props} variant="drawer" />;
}
