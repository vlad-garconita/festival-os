"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useNotifications, type NotificationKind } from "@/lib/field/notifications";
import { formatTime } from "@/lib/labels";
import { GlassCard } from "../_components/ui/glass-card";
import { MagneticButton } from "../_components/ui/magnetic-button";

const KIND: Record<NotificationKind, { label: string; color: string }> = {
  assignment: { label: "Atribuire", color: "var(--cyan)" },
  urgent: { label: "Urgent", color: "var(--color-critical)" },
  incident_update: { label: "Raportul tău", color: "var(--color-medium)" },
  manager_message: { label: "Mesaj manager", color: "var(--violet)" },
  task_update: { label: "Sarcină", color: "var(--color-done)" },
  manager_queue: { label: "De decis", color: "var(--color-high)" },
};

export default function NotificationsPage() {
  const { notifications, isRead, markAllRead, unreadCount } = useNotifications();

  // Le marcăm citite la ieșirea din ecran, ca utilizatorul să vadă ce era nou cât timp e aici.
  const markRef = useRef(markAllRead);
  useEffect(() => {
    markRef.current = markAllRead;
  });
  useEffect(() => () => markRef.current(), []);

  return (
    <main className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{unreadCount} necitite</p>
          <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Alerte</h1>
        </div>
        {unreadCount > 0 && (
          <MagneticButton variant="ghost" onClick={markAllRead}>
            Marchează citite
          </MagneticButton>
        )}
      </div>

      {notifications.length === 0 ? (
        <GlassCard className="p-5 text-sm text-muted">Nicio notificare. Atribuirile, alertele și actualizările rapoartelor tale apar aici, în timp real.</GlassCard>
      ) : (
        <ol className="stagger space-y-3">
          {notifications.map((item) => {
            const style = KIND[item.kind];
            const unread = !isRead(item.id);
            return (
              <li key={item.id}>
                <Link href={item.href} className="block">
                  <GlassCard depth="card" lift glow={item.urgent ? "var(--color-critical)" : unread ? style.color : undefined} className="p-4">
                    <div className="flex items-center justify-between gap-3 text-[12px] font-bold uppercase tracking-wider">
                      <span style={{ color: style.color }}>
                        {unread && <span aria-label="necitită" className="mr-2 inline-block size-2 rounded-full align-middle" style={{ background: style.color, boxShadow: `0 0 10px ${style.color}` }} />}
                        {style.label}
                      </span>
                      <span className="text-muted">{formatTime(item.at)}</span>
                    </div>
                    <p className={`mt-1.5 font-semibold ${unread ? "text-ink" : "text-muted"}`}>{item.title}</p>
                    {item.body && <p className="mt-0.5 text-sm leading-relaxed text-muted">{item.body}</p>}
                  </GlassCard>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </main>
  );
}
