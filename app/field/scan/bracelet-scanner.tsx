"use client";

import { incidentHref } from "@/lib/mobile";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BRACELETS, braceletScanEvent, findBracelet, scanReasonFor, type Bracelet, type ScanReason } from "@/lib/bracelets";
import { useOpsEvents } from "@/lib/field/events";
import { createLocalValue } from "@/lib/field/local-value";
import { useFieldSession } from "@/lib/field/session";
import { useNfc } from "@/lib/field/use-nfc";
import { useIncidents } from "@/lib/incident-store";
import { zoneName } from "@/lib/labels";
import { FuturisticSelect } from "../_components/ui/fields";
import { GlassCard } from "../_components/ui/glass-card";
import { MagneticButton } from "../_components/ui/magnetic-button";

// Cipurile reale pe care echipa le-a legat de un profil demonstrativ, doar pe acest telefon.
const pairedValue = createLocalValue<Record<string, string>>("festival-os.field.demo-bracelets", (raw) => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
});

export function BraceletScanner() {
  const { session, team, signature } = useFieldSession();
  const { incidents } = useIncidents();
  const { add } = useOpsEvents();
  const paired = pairedValue.useValue() ?? {};
  const requested = useSearchParams().get("incident");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ bracelet: Bracelet; incidentId: string | null } | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null);

  // Fișa se citește de sus, chiar dacă lista de brățări era derulată.
  useEffect(() => {
    if (opened) window.scrollTo(0, 0);
  }, [opened]);

  const reason = scanReasonFor(session?.departmentId);
  const open = incidents.filter((incident) => incident.status !== "rezolvat");
  const mine = open.find((incident) => team !== null && incident.teamId === team.id && (incident.status === "aprobat" || incident.status === "in_lucru"));
  const incidentId = open.find((incident) => incident.id === (chosenId ?? requested ?? mine?.id))?.id ?? "";

  function show(bracelet: Bracelet) {
    if (!reason) return;
    setUnknown(null);
    setOpened({ bracelet, incidentId: incidentId || null });
    if (incidentId) void add(braceletScanEvent(incidentId, bracelet.code, reason, team?.id ?? null, signature));
  }

  const nfc = useNfc((serial) => {
    const bracelet = findBracelet(paired[serial]);
    if (bracelet) show(bracelet);
    else setUnknown(serial);
  });

  function pair(bracelet: Bracelet) {
    if (unknown) pairedValue.write({ ...paired, [unknown]: bracelet.code });
    show(bracelet);
  }

  if (!reason) {
    return (
      <main>
        <GlassCard depth="panel" className="p-5 leading-relaxed">
          <h1 className="font-sign text-3xl font-extrabold">Doar pentru Medical și Securitate</h1>
          <p className="mt-2 text-muted">Brățara conține date personale. Dacă cineva are nevoie de ajutor, raportează un incident.</p>
        </GlassCard>
      </main>
    );
  }

  if (opened) {
    return (
      <main className="space-y-4">
        <Record bracelet={opened.bracelet} reason={reason} />
        <p className="text-sm leading-relaxed text-muted">
          {opened.incidentId ? "În istoricul incidentului apar codul brățării, motivul și numele tău. Datele persoanei nu se salvează." : "Scanarea nu e legată de un incident, deci nu apare în istoric."}
        </p>
        {opened.incidentId && (
          <Link href={incidentHref(opened.incidentId)} className="mbtn mbtn--secondary mbtn--block">
            Înapoi la incident
          </Link>
        )}
        <MagneticButton variant="primary" size="lg" block onClick={() => setOpened(null)}>
          Închide fișa
        </MagneticButton>
      </main>
    );
  }

  return (
    <main className="space-y-4">
      <div>
        <h1 className="font-sign text-5xl font-extrabold leading-none text-holo">Scanează brățara</h1>
        <p className="mt-2 leading-relaxed text-muted">
          {reason === "medical" ? "Vezi alergiile, bolile declarate și contactul de urgență." : "Vezi dacă biletul e valabil și unde are acces persoana."}
        </p>
      </div>

      <FuturisticSelect label="Pentru incidentul" value={incidentId} onChange={(event) => setChosenId(event.target.value)}>
        <option value="">Fără incident</option>
        {open.map((incident) => (
          <option key={incident.id} value={incident.id}>
            {incident.triage?.type ?? "Incident în analiză"}, {zoneName(incident.zoneId)}
          </option>
        ))}
      </FuturisticSelect>

      <GlassCard depth="card" className="space-y-3 p-4">
        {nfc.supported ? (
          <>
            <p role="status" className="leading-relaxed">
              {nfc.scanning ? "Ține brățara lipită de spatele telefonului." : "Apasă butonul, apoi apropie brățara de spatele telefonului."}
            </p>
            <MagneticButton variant={nfc.scanning ? "ghost" : "primary"} size="lg" block onClick={nfc.scanning ? nfc.stop : nfc.start}>
              {nfc.scanning ? "Oprește scanarea" : "Pornește scanarea NFC"}
            </MagneticButton>
          </>
        ) : (
          <p className="leading-relaxed text-muted">Citirea NFC merge doar în Chrome, pe un telefon Android. Aici poți folosi brățările demonstrative.</p>
        )}
        {nfc.error && (
          <p role="alert" className="text-high">
            {nfc.error}
          </p>
        )}
        {unknown && (
          <p role="alert" className="leading-relaxed">
            Cipul {unknown} a fost citit, dar nu e în listă. Pentru demonstrație, alege mai jos ce persoană să reprezinte.
          </p>
        )}
      </GlassCard>

      <section className="space-y-2">
        <h2 className="text-lg font-bold">Brățări demonstrative</h2>
        <p className="text-sm text-muted">Persoane și date fictive.</p>
        {BRACELETS.map((bracelet) => (
          <MagneticButton key={bracelet.code} variant="secondary" block onClick={() => pair(bracelet)}>
            {unknown ? `Leagă cipul de ${bracelet.code}` : `Scanează ${bracelet.code}`}
          </MagneticButton>
        ))}
      </section>
    </main>
  );
}

function Record({ bracelet, reason }: { bracelet: Bracelet; reason: ScanReason }) {
  const blocked = bracelet.status === "blocata";
  const { medical } = bracelet;
  const rows =
    reason === "medical"
      ? [
          ["Alergii", medical.allergies],
          ["Boli declarate", medical.conditions],
          ["Tratament", medical.medication],
          ["Contact de urgență", medical.contact],
        ]
      : [
          ["Bilet", bracelet.ticket],
          ["Acces", bracelet.access],
          ...(bracelet.guardian ? [["Însoțitor", bracelet.guardian]] : []),
        ];

  return (
    <GlassCard depth="panel" glow={reason === "securitate" ? (blocked ? "var(--color-critical)" : "var(--color-done)") : undefined} className="space-y-4 p-5">
      <div>
        <p className="text-sm text-muted">Brățara {bracelet.code}, date fictive</p>
        <h1 className="mt-1 font-sign text-4xl font-extrabold leading-none">{bracelet.name}</h1>
        <p className="mt-2 text-lg">{bracelet.age} ani</p>
      </div>
      {reason === "securitate" && (
        <p className="text-xl font-bold" style={{ color: blocked ? "var(--color-critical)" : "var(--color-done)" }}>
          {blocked ? "Brățară blocată" : "Brățară valabilă"}
        </p>
      )}
      <dl className="space-y-3">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="text-lg font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {reason === "securitate" && bracelet.securityNote && <p className="font-semibold leading-relaxed">{bracelet.securityNote}</p>}
      <p className="text-sm leading-relaxed text-muted">
        {reason === "medical" ? "Datele sunt declarate de vizitator. Dacă persoana e conștientă, confirmă-le cu ea." : "Datele medicale le vede doar echipa medicală."}
      </p>
    </GlassCard>
  );
}
