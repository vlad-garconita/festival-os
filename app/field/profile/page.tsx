"use client";

import { useFieldSession } from "@/lib/field/session";
import { useFieldSync } from "@/lib/field/sync";
import { FESTIVAL } from "@/lib/mock-data";
import { departmentName, zoneName } from "@/lib/labels";

export default function FieldProfilePage() {
  const { session, team, signOut } = useFieldSession();
  const { networkOnline, simulatedOffline, setSimulatedOffline, pending, online, retry } = useFieldSync();

  return (
    <main className="space-y-6">
      <section>
        <h1 className="font-sign text-4xl font-bold">{session?.name}</h1>
        <p className="text-sm text-muted">Personal de teren</p>
      </section>

      <dl className="divide-y divide-line rounded-lg border border-line bg-surface/80 text-sm">
        <Row label="Festival" value={FESTIVAL.name} />
        <Row label="Departament" value={team ? departmentName(team.departmentId) : "—"} />
        <Row label="Echipă" value={team?.name ?? "—"} />
        <Row label="Post" value={team ? zoneName(team.zoneId) : "—"} />
      </dl>

      <section className="rounded-lg border border-line bg-surface/80 p-4">
        <h2 className="font-semibold">Conexiune</h2>
        <p className="mt-1 text-sm text-muted">
          Rețea: {networkOnline ? "conectat" : "fără internet"} · rapoarte pe telefon: {pending.length}
        </p>
        <label className="mt-4 flex items-center justify-between gap-4">
          <span>
            <span className="block font-semibold">Simulează offline</span>
            <span className="block text-xs leading-relaxed text-muted">
              Pentru demo: aplicația se poartă ca fără internet, fără să oprești Wi-Fi-ul.
            </span>
          </span>
          <input
            type="checkbox"
            checked={simulatedOffline}
            onChange={(event) => setSimulatedOffline(event.target.checked)}
            className="size-6 shrink-0 accent-[var(--color-high)]"
          />
        </label>
        {online && pending.length > 0 && (
          <button type="button" onClick={retry} className="mt-4 text-sm font-semibold">
            Trimite acum rapoartele de pe telefon
          </button>
        )}
      </section>

      <button
        type="button"
        onClick={signOut}
        className="w-full rounded border border-line px-4 py-3.5 font-semibold text-critical"
      >
        Ieși din tură
      </button>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 px-4 py-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-semibold">{value}</dd>
    </div>
  );
}
