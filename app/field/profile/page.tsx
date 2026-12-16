"use client";

import { ROLE_LABEL } from "@/lib/hierarchy";
import { useFieldSession } from "@/lib/field/session";
import { useOpsEvents } from "@/lib/field/events";
import { useNotificationPrefs } from "@/lib/field/notifications";
import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL } from "@/lib/mock-data";
import { departmentName, zoneName } from "@/lib/labels";
import { OfflineReady } from "../_components/offline-ready";
import { AlertSetup } from "../_components/alert-setup";
import { GlassCard } from "../_components/ui/glass-card";
import { MagneticButton, MagneticLink } from "../_components/ui/magnetic-button";
import { StatusIndicator } from "../_components/ui/status-indicator";
import { useToast } from "../_components/ui/toast";

export default function FieldProfilePage() {
  const { session, team, title, signOut } = useFieldSession();
  const { prefs, setPrefs } = useNotificationPrefs();
  const { live } = useIncidents();
  const { mode: eventsMode, pendingWrites } = useOpsEvents();
  const { networkOnline, simulatedOffline, setSimulatedOffline, waiting, online, retry } = useFieldSync();
  const toast = useToast();
  const initials = (session?.name ?? "?")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function toggleOffline(value: boolean) {
    setSimulatedOffline(value);
    toast(
      value
        ? { tone: "warning", title: "Mod offline simulat", description: "Rapoartele și răspunsurile rămân pe telefon." }
        : { tone: "success", title: "Din nou online", description: waiting ? "Se trimite ce a rămas pe telefon." : undefined },
    );
  }

  return (
    <main className="stagger space-y-4">
      <GlassCard depth="panel" className="flex items-center gap-4 p-5">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[var(--cyan)] via-[var(--blue)] to-[var(--violet)] font-sign text-2xl font-extrabold text-night shadow-[0_0_30px_-6px_var(--cyan)]">
          {initials}
        </span>
        <div className="min-w-0">
          <h1 className="truncate font-sign text-3xl font-extrabold">{session?.name}</h1>
          <p className="text-sm text-muted">{team ? `${title} · ${team.name}` : title}</p>
        </div>
      </GlassCard>

      <GlassCard depth="card" className="divide-y divide-white/5 text-sm">
        <Row label="Festival" value={FESTIVAL.name} />
        <Row label="Departament" value={session ? departmentName(session.departmentId) : "—"} />
        <Row label="Echipă" value={team?.name ?? "—"} />
        <Row label="Post" value={team ? zoneName(team.zoneId) : "—"} />
        <Row label="Rol" value={session ? ROLE_LABEL[session.role] : "—"} />
      </GlassCard>

      <div className="grid grid-cols-2 gap-2">
        <MagneticLink href="/field/team" variant="secondary" block>
          {team ? "Echipa mea" : "Echipele mele"}
        </MagneticLink>
        <MagneticLink href="/field/notifications" variant="secondary" block>
          Notificări
        </MagneticLink>
      </div>

      <GlassCard depth="card" className="space-y-4 p-5">
        <h2 className="font-bold">Notificări</h2>
        <Toggle
          label="Doar alerte urgente"
          hint="Ascunde actualizările obișnuite; atribuirile critice și alertele din zona ta rămân."
          checked={prefs.urgentOnly}
          onChange={(value) => setPrefs({ ...prefs, urgentOnly: value })}
        />
        <Toggle
          label="Vibrație la notificări noi"
          hint="Pentru notificările obișnuite. Alertele ridicate și critice vibrează oricum (unde telefonul permite)."
          checked={prefs.vibrate}
          onChange={(value) => setPrefs({ ...prefs, vibrate: value })}
        />
      </GlassCard>

      <AlertSetup />

      <GlassCard depth="card" className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Conexiune</h2>
          <StatusIndicator live color={online ? "var(--color-done)" : "var(--color-high)"} label={online ? "Online" : "Offline"} className="text-xs font-bold uppercase" />
        </div>
        <p className="mt-1 text-sm text-muted">
          Rețea: {networkOnline ? "conectat" : "fără internet"} · de trimis: {waiting}
        </p>
        <label className="mt-5 flex cursor-pointer items-center justify-between gap-4">
          <span>
            <span className="block font-semibold">Simulează offline</span>
            <span className="block text-xs leading-relaxed text-muted">Pentru demo: aplicația se poartă ca fără internet, fără să oprești Wi-Fi-ul.</span>
          </span>
          <span className="relative inline-flex shrink-0">
            <input type="checkbox" role="switch" checked={simulatedOffline} onChange={(event) => toggleOffline(event.target.checked)} className="peer sr-only" />
            <span className="h-8 w-14 rounded-full border border-white/10 bg-white/5 transition-colors peer-checked:border-[var(--color-high)] peer-checked:bg-[rgb(255_176_74/0.25)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--cyan)]" />
            <span className="absolute top-1 left-1 size-6 rounded-full bg-ink shadow transition-transform peer-checked:translate-x-6 peer-checked:bg-[var(--color-high)] peer-checked:shadow-[0_0_14px_var(--color-high)]" />
          </span>
        </label>
        {online && waiting > 0 && (
          <MagneticButton variant="secondary" block className="mt-4" onClick={retry}>
            Trimite acum ce e pe telefon
          </MagneticButton>
        )}
      </GlassCard>

      <OfflineReady />

      <GlassCard depth="card" className="divide-y divide-white/5 text-sm">
        <Row label="Aplicație" value="FESTIVAL OS · Teren" />
        <Row label="Server" value={live ? "Supabase · live" : "Mod demo local"} />
        <Row label="Jurnal operațional" value={eventsMode === "supabase" ? `Supabase${pendingWrites ? ` · ${pendingWrites} în așteptare` : ""}` : eventsMode === "local" ? "Local (tabela lipsește)" : "Se conectează…"} />
        <Row label="Date" value="DATE DE SIMULARE" />
      </GlassCard>

      <MagneticButton variant="danger" block onClick={signOut}>
        Ieși din tură
      </MagneticButton>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-5 py-3.5">
      <span className="text-muted">{label}</span>
      <span className="text-right font-semibold">{value}</span>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4">
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="block text-xs leading-relaxed text-muted">{hint}</span>
      </span>
      <span className="relative inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
        <span className="h-8 w-14 rounded-full border border-white/10 bg-white/5 transition-colors peer-checked:border-[var(--cyan)] peer-checked:bg-[rgb(57_230_255/0.2)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--cyan)]" />
        <span className="absolute top-1 left-1 size-6 rounded-full bg-ink shadow transition-transform peer-checked:translate-x-6 peer-checked:bg-[var(--cyan)] peer-checked:shadow-[0_0_14px_var(--cyan)]" />
      </span>
    </label>
  );
}
