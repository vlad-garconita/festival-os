"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { teamName } from "./labels";
import { DEMO_INCIDENTS, TEAMS } from "./mock-data";
import { addToOutbox, readOutbox, removeFromOutbox, useOutbox, type IncidentReport } from "./outbox";
import { supabase } from "./supabase";
import type { HistoryEntry, Incident, IncidentStatus, Triage } from "./types";

export type { IncidentReport } from "./outbox";
export type ReportResult = "trimis" | "in_asteptare" | "respins";

interface IncidentStore {
  incidents: Incident[];
  pendingReports: IncidentReport[];
  loading: boolean;
  online: boolean;
  error: string | null;
  live: boolean;
  reportIncident: (report: IncidentReport) => Promise<ReportResult>;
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

type Change = { type: "save"; incident: Incident } | { type: "delete"; id: string };

const COLUMNS = "id, description, zone_id, photo_url, reported_by, status, triage, team_id, history";
const REQUEST_TIMEOUT = 8000;
const RETRY_INTERVAL = 5000;
const DUPLICATE_KEY = "23505";
const INVALID_DATA = /^(22|23502|23514)/;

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

function reportedAt(incident: Incident) {
  return Date.parse(incident.history[0].at);
}

function applyChange(incidents: Incident[], change: Change) {
  if (change.type === "delete") return incidents.filter((item) => item.id !== change.id);
  const { incident } = change;
  const existing = incidents.find((item) => item.id === incident.id);
  if (existing) {
    if (existing.history.length > incident.history.length) return incidents;
    return incidents.map((item) => (item.id === incident.id ? incident : item));
  }
  return [...incidents, incident].sort((a, b) => reportedAt(b) - reportedAt(a));
}

async function sendReport(report: IncidentReport): Promise<"trimis" | "reincearca" | "respins"> {
  if (!supabase) return "trimis";
  const { error } = await supabase
    .from("incidents")
    .insert({
      id: report.id,
      description: report.description,
      zone_id: report.zoneId,
      photo_url: report.photoUrl,
      reported_by: report.reportedBy,
      reported_at: report.reportedAt,
    })
    .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
  if (!error || error.code === DUPLICATE_KEY) return "trimis";
  return INVALID_DATA.test(error.code ?? "") ? "respins" : "reincearca";
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [incidents, setIncidents] = useState<Incident[]>(supabase ? [] : DEMO_INCIDENTS);
  const [loading, setLoading] = useState(supabase !== null);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pendingReports = useOutbox();
  const refreshing = useRef<Promise<void> | null>(null);
  const changesDuringRefresh = useRef<Change[]>([]);
  const sending = useRef<Promise<void> | null>(null);
  const rejected = useRef(new Set<string>());

  const apply = useCallback((change: Change) => {
    if (refreshing.current) changesDuringRefresh.current.push(change);
    setIncidents((current) => applyChange(current, change));
  }, []);

  const refresh = useCallback(() => {
    if (!supabase) return Promise.resolve();
    if (refreshing.current) return refreshing.current;
    const client = supabase;
    changesDuringRefresh.current = [];

    async function load() {
      const { data, error: loadError } = await client
        .from("incidents")
        .select(COLUMNS)
        .order("reported_at", { ascending: false })
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
      setLoading(false);
      setOnline(!loadError);
      if (loadError) return;
      const loaded = (data as IncidentRow[]).map(fromRow);
      setIncidents(changesDuringRefresh.current.reduce(applyChange, loaded));
    }

    refreshing.current = load().finally(() => {
      refreshing.current = null;
    });
    return refreshing.current;
  }, []);

  const sendPending = useCallback(() => {
    if (sending.current) return sending.current;

    async function send() {
      let next = readOutbox()[0];
      while (next) {
        const result = await sendReport(next);
        if (result === "reincearca") return;
        if (result === "respins") {
          rejected.current.add(next.id);
          setError("Un raport nu a fost acceptat. Verifică descrierea și trimite-l din nou.");
        }
        removeFromOutbox(next.id);
        next = readOutbox()[0];
      }
    }

    sending.current = send().finally(() => {
      sending.current = null;
    });
    return sending.current;
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let subscribed = false;

    function sync() {
      void refresh();
      void sendPending();
    }

    function handleOffline() {
      setOnline(false);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") sync();
    }

    const channel = client
      .channel("incidents")
      .on<IncidentRow>("postgres_changes", { event: "*", schema: "public", table: "incidents" }, (payload) => {
        if (payload.eventType === "DELETE") {
          if (payload.old.id) apply({ type: "delete", id: payload.old.id });
        } else {
          apply({ type: "save", incident: fromRow(payload.new) });
        }
      })
      .subscribe((status) => {
        subscribed = status === "SUBSCRIBED";
        if (subscribed) sync();
      });

    const retry = setInterval(() => {
      if (!subscribed) void refresh();
      if (readOutbox().length > 0) void sendPending();
    }, RETRY_INTERVAL);

    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(retry);
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
      void client.removeChannel(channel);
    };
  }, [apply, refresh, sendPending]);

  async function change(
    incidentId: string,
    from: IncidentStatus,
    to: IncidentStatus,
    fields: { triage?: Triage; teamId?: string },
  ) {
    setError(null);

    if (!supabase) {
      const incident = incidents.find((item) => item.id === incidentId);
      if (incident?.status !== from) return false;
      const teamId = fields.teamId ?? incident.teamId;
      const actor = to === "analizat" ? "AI" : to === "aprobat" ? "Manager" : teamName(teamId);
      apply({
        type: "save",
        incident: {
          ...incident,
          status: to,
          teamId,
          triage: fields.triage ?? incident.triage,
          history: [...incident.history, { at: new Date().toISOString(), status: to, actor }],
        },
      });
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
      .select(COLUMNS)
      .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
    if (updateError) {
      setError(
        INVALID_DATA.test(updateError.code ?? "")
          ? "Analiza incidentului este incompletă."
          : "Modificarea nu s-a salvat. Verifică internetul și încearcă din nou.",
      );
      return false;
    }
    if (data.length > 0) {
      apply({ type: "save", incident: fromRow(data[0] as IncidentRow) });
      return true;
    }

    const { data: existing } = await supabase
      .from("incidents")
      .select(COLUMNS)
      .eq("id", incidentId)
      .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT))
      .maybeSingle();
    const row = existing as IncidentRow | null;
    if (row) apply({ type: "save", incident: fromRow(row) });
    if (row?.status === to && (!fields.teamId || row.team_id === fields.teamId)) return true;
    setError("Altcineva a actualizat deja acest incident.");
    return false;
  }

  async function reportIncident(report: IncidentReport): Promise<ReportResult> {
    setError(null);
    if (!supabase) {
      apply({
        type: "save",
        incident: {
          id: report.id,
          description: report.description,
          zoneId: report.zoneId,
          photoUrl: report.photoUrl,
          reportedBy: report.reportedBy,
          status: "raportat",
          triage: null,
          teamId: null,
          history: [{ at: report.reportedAt, status: "raportat", actor: report.reportedBy }],
        },
      });
      return "trimis";
    }

    addToOutbox(report);
    await sendPending();
    if (rejected.current.has(report.id)) return "respins";
    return readOutbox().some((item) => item.id === report.id) ? "in_asteptare" : "trimis";
  }

  const store: IncidentStore = {
    incidents,
    pendingReports,
    loading,
    online,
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
