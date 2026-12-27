"use client";

import { useEffect, useState } from "react";
import { ALERT_LEVELS, playAlert, stopAlert, unlockAlerts, vibrationSupported } from "@/lib/field/alerts";
import { SEVERITY_COLOR } from "@/lib/labels";
import { MOBILE } from "@/lib/mobile";
import { noticePermission, type NoticePermission } from "@/lib/native";
import type { Severity } from "@/lib/types";
import { GlassCard } from "./ui/glass-card";
import { MagneticButton } from "./ui/magnetic-button";

const LEVELS: Severity[] = ["critica", "ridicata", "medie", "scazuta"];

// Activarea alertelor de urgență + test pentru fiecare nivel. Spune clar ce suportă telefonul.
export function AlertSetup() {
  const [ready, setReady] = useState(false);
  const [permission, setPermission] = useState<NoticePermission>("default");
  const [vibration, setVibration] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    void Promise.resolve().then(() => {
      void noticePermission().then(setPermission).catch(() => undefined);
      setVibration(vibrationSupported());
      setIos(!MOBILE && /iPad|iPhone|iPod/.test(navigator.userAgent));
    });
  }, []);

  async function enable() {
    setReady(await unlockAlerts());
    setPermission(await noticePermission(true));
  }

  return (
    <GlassCard depth="card" className="space-y-4 p-5">
      <div>
        <h2 className="font-bold">Alerte de urgență</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Sunet și vibrație după gravitate: critic = cel mai puternic, scăzut = cel mai discret, dar tot mai vizibil decât o notificare obișnuită.
          Alertele ridicate și critice nu pot fi oprite din preferințe.
        </p>
      </div>
      <MagneticButton variant="primary" block onClick={enable}>
        {ready ? "Alerte active ✓" : "Activează alertele"}
      </MagneticButton>
      <div className="grid grid-cols-2 gap-2">
        {LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={async () => {
              await unlockAlerts();
              setReady(true);
              playAlert(level);
            }}
            className="min-h-12 rounded-2xl border px-3 text-sm font-bold"
            style={{ borderColor: SEVERITY_COLOR[level], color: SEVERITY_COLOR[level] }}
          >
            Test {ALERT_LEVELS[level].label.toLowerCase()}
          </button>
        ))}
      </div>
      <MagneticButton variant="ghost" block onClick={stopAlert}>
        Oprește testul
      </MagneticButton>
      <ul className="space-y-1 text-xs leading-relaxed text-muted">
        <li>Vibrație: {vibration ? "suportată pe acest telefon" : "nesuportată de acest browser (iPhone nu permite vibrația din web)"}.</li>
        <li>
          Notificări în fundal:{" "}
          {permission === "granted" ? "permise" : permission === "denied" ? "blocate din setări" : permission === "unsupported" ? "nesuportate aici" : "încă nepermise"}.
          {MOBILE && " Vin doar cât aplicația mai e activă în fundal; cu ea închisă sau cu ecranul blocat de mai mult timp, nu."}
          {ios && " Pe iPhone merg doar după „Adaugă pe ecranul principal”."}
        </li>
        <li>Volumul îl stabilește telefonul: aplicația nu poate trece peste modul silențios sau „Nu deranja”.</li>
      </ul>
    </GlassCard>
  );
}
