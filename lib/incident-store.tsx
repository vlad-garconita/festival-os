"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { teamName } from "./labels";
import { DEMO_INCIDENTS, TEAMS } from "./mock-data";
import { supabase } from "./supabase";
import type { HistoryEntry, Incident, IncidentStatus, Triage } from "./types";

export interface IncidentReport {
  id: string;
  description: string;
  zoneId: string;
  reportedBy: string;
  reportedAt: string;
  photoUrl: string | null;
}

interface IncidentStore {
  incidents: Incident[];
  loading: boolean;
  error: string | null;
  live: boolean;
  reportIncident: (report: IncidentReport) => Promise<boolean>;
  saveTriage: (incidentId: string, triage: Triage) => Promise<boolean>;
  approve: (incidentId: string, teamId: string) => Promise<boolean>;
  setTeamStatus: (incidentId: string, status: "in_lucru" | "rezolvat") => Promise<boolean>;
}

interface IncidentRow {
  id: string;
  description: string;
  zone_id: string;
  photo_url: string | null;
  reported_by: string;
  status: IncidentStatus;
  triage: Triage | null;
  team_id: string | null;
  history: HistoryEntry[];
}

const DUPLICATE_KEY = "23505";

const IncidentContext = createContext<IncidentStore | null>(null);

export function newIncidentId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromRow(row: IncidentRow): Incident {
  return {
    id: row.id,
    description: row.description,
    zoneId: row.zone_id,
    photoUrl: row.photo_url,
    reportedBy: row.reported_by,
    status: row.status,
    triage: row.triage,
    teamId: row.team_id,
    history: row.history.map((entry) => ({
      ...entry,
      actor: TEAMS.some((team) => team.id === entry.actor) ? teamName(entry.actor) : entry.actor,
    })),
  };
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [incidents, setIncidents] = useState<Incident[]>(supabase ? [] : DEMO_INCIDENTS);
  const [loading, setLoading] = useState(supabase !== null);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    const request = ++latestRequest.current;
    const { data, error: loadError } = await supabase
      .from("incidents")
      .select("id, description, zone_id, photo_url, reported_by, status, triage, team_id, history")
      .order("reported_at", { ascending: false });
    if (request !== latestRequest.current) return;
    setLoading(false);
    if (loadError) {
      setError("Nu pot încărca incidentele. Verifică conexiunea la internet.");
      return;
    }
    setError(null);
    setIncidents((data as IncidentRow[]).map(fromRow));
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client
      .channel("incidents")
      .on("postgres_changes", { event: "*", schema: "public", table: "incidents" }, () => void refresh())
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void refresh();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setLoading(false);
          setError("Actualizările live sunt întrerupte. Se încearcă reconectarea.");
        }
      });
    return () => {
      void client.removeChannel(channel);
    };
  }, [refresh]);

  async function change(
    incidentId: string,
    from: IncidentStatus,
    to: IncidentStatus,
    fields: { triage?: Triage; teamId?: string },
  ) {
    if (!supabase) {
      const incident = incidents.find((item) => item.id === incidentId);
      if (incident?.status !== from) return false;
      const teamId = fields.teamId ?? incident.teamId;
      const actor = to === "analizat" ? "AI" : to === "aprobat" ? "Manager" : teamName(teamId);
      const updated: Incident = {
        ...incident,
        status: to,
        teamId,
        triage: fields.triage ?? incident.triage,
        history: [...incident.history, { at: new Date().toISOString(), status: to, actor }],
      };
      setIncidents((current) => current.map((item) => (item.id === incidentId ? updated : item)));
      return true;
    }

    const { data, error: updateError } = await supabase
      .from("incidents")
      .update({
        status: to,
        ...(fields.triage && { triage: fields.triage }),
        ...(fields.teamId && { team_id: fields.teamId }),
      })
      .eq("id", incidentId)
      .eq("status", from)
      .select("id");
    if (updateError) {
      setError("Modificarea nu s-a salvat. Verifică internetul și încearcă din nou.");
      return false;
    }
    await refresh();
    if (data.length === 0) {
      setError("Altcineva a actualizat deja acest incident.");
      return false;
    }
    return true;
  }

  async function reportIncident(report: IncidentReport) {
    if (!supabase) {
      const incident: Incident = {
        id: report.id,
        description: report.description,
        zoneId: report.zoneId,
        photoUrl: report.photoUrl,
        reportedBy: report.reportedBy,
        status: "raportat",
        triage: null,
        teamId: null,
        history: [{ at: report.reportedAt, status: "raportat", actor: report.reportedBy }],
      };
      setIncidents((current) =>
        current.some((item) => item.id === report.id) ? current : [incident, ...current],
      );
      return true;
    }

    const { error: insertError } = await supabase.from("incidents").insert({
      id: report.id,
      description: report.description,
      zone_id: report.zoneId,
      photo_url: report.photoUrl,
      reported_by: report.reportedBy,
      reported_at: report.reportedAt,
    });
    if (insertError && insertError.code !== DUPLICATE_KEY) {
      setError("Raportul nu s-a trimis. Verifică internetul și încearcă din nou.");
      return false;
    }
    await refresh();
    return true;
  }

  const store: IncidentStore = {
    incidents,
    loading,
    error,
    live: supabase !== null,
    reportIncident,
    saveTriage: (incidentId, triage) => change(incidentId, "raportat", "analizat", { triage }),
    approve: (incidentId, teamId) => change(incidentId, "analizat", "aprobat", { teamId }),
    setTeamStatus: (incidentId, status) =>
      change(incidentId, status === "in_lucru" ? "aprobat" : "in_lucru", status, {}),
  };

  return <IncidentContext.Provider value={store}>{children}</IncidentContext.Provider>;
}

export function useIncidents() {
  const store = useContext(IncidentContext);
  if (!store) throw new Error("useIncidents trebuie folosit în interiorul IncidentProvider");
  return store;
}
