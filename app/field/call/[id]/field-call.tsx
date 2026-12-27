"use client";

import { incidentHref } from "@/lib/mobile";
import { CallScreen } from "@/components/call/call-screen";
import { useFieldSession } from "@/lib/field/session";

export function FieldCall({ incidentId }: { incidentId: string }) {
  const { session, team, title } = useFieldSession();
  const identity = session
    ? { name: session.name, role: session.role, teamId: session.teamId, label: team ? `${title} · ${team.name}` : title }
    : null;
  return <CallScreen incidentId={incidentId} identity={identity} backHref={incidentHref(incidentId)} />;
}
