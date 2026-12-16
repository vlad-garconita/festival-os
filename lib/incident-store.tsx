"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { teamPing } from "./dispatch/ping";
import { DIRECTOR, applyDraft, cleanDraft, directorCode, teamChanges, type DirectorDraft } from "./director";
import { RECALL, useOpsEvents, type OpsEvent } from "./field/events";
import { incidentsToKeep, readCopy, writeCopy } from "./local-copy";
import { loadAllPages } from "./pages";
import { withDecisionNames } from "./hierarchy";
import { teamName } from "./labels";
import { DEMO_INCIDENTS, TEAMS } from "./mock-data";
import { addToOutbox, readOutbox, removeFromOutbox, useOutbox, type IncidentReport, type OutboxReport } from "./outbox";
import { compressPhoto, deletePhoto, readPhoto, savePhoto, uploadPhoto } from "./photos";
import { supabase } from "./supabase";
import type { HistoryEntry, Incident, IncidentStatus, Triage } from "./types";

export { newIncidentId } from "./id";
export type { IncidentReport } from "./outbox";
export type ReportResult = "trimis" | "in_asteptare" | "respins";

interface IncidentStore {
  incidents: Incident[];
  pendingReports: IncidentReport[];
  loading: boolean;
  online: boolean;
  /** datele de pe ecran au venit de pe server, nu doar din copia de pe dispozitiv; fără asta nu pornește nimic automat */
  fresh: boolean;
  /** ultima dată când am știut sigur că datele sunt la zi */
  syncedAt: string | null;
  simulatedOffline: boolean;
  setSimulatedOffline: (value: boolean) => void;
  sync: () => void;
  error: string | null;
  live: boolean;
  reportIncident: (report: IncidentReport, photo?: Blob | null) => Promise<ReportResult>;
  saveTriage: (incidentId: string, triage: Triage) => Promise<boolean>;
  approve: (incidentId: string, teamId: string) => Promise<boolean>;
  setTeamStatus: (incidentId: string, status: "in_lucru" | "rezolvat") => Promise<boolean>;
  /** Codul se ține minte pe dispozitiv doar dacă baza de date îl acceptă. Fără bază (date locale) nu e nevoie de cod. */
  unlockDirector: (code: string) => Promise<"ok" | "gresit" | "fara_raspuns">;
  directorSave: (incident: Incident, draft: DirectorDraft) => Promise<boolean>;
  directorDelete: (incidentIds: string[]) => Promise<boolean>;
}

interface IncidentRow {
  id: string;
  description: string;
  zone_id: string;
  pos_x: number | null;
  pos_y: number | null;
  photo_url: string | null;
  reported_by: string;
  status: IncidentStatus;
  triage: Triage | null;
  team_id: string | null;
  history: HistoryEntry[];
}

type Change = { type: "save"; incident: Incident } | { type: "delete"; id: string };

const COLUMNS = "id, description, zone_id, pos_x, pos_y, photo_url, reported_by, status, triage, team_id, history";
const REQUEST_TIMEOUT = 8000;
const RETRY_INTERVAL = 5000;
const COPY_KEY = "incidents";
const COPY_DELAY = 1000;
const COPY_REFRESH = 60_000;
const DUPLICATE_KEY = "23505";
const WRONG_CODE = "42501";
const INVALID_DATA = /^(22|23502|23514)/;

export const IncidentContext = createContext<IncidentStore | null>(null);

function fromRow(row: IncidentRow): Incident {
  return {
    id: row.id,
    description: row.description,
    zoneId: row.zone_id,
    position: row.pos_x == null || row.pos_y == null ? null : { x: row.pos_x, y: row.pos_y },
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

interface SendResult {
  status: "trimis" | "reincearca" | "respins";
  photoLost: boolean;
}

async function sendReport(report: OutboxReport): Promise<SendResult> {
  if (!supabase) return { status: "reincearca", photoLost: false };

  let photoUrl = report.photoUrl;
  let photoLost = false;
  if (report.hasPhoto) {
    const photo = await readPhoto(report.id).catch(() => null);
    const upload = photo ? await uploadPhoto(report.id, photo) : null;
    if (upload?.status === "reincearca") return { status: "reincearca", photoLost: false };
    if (upload?.status === "trimisa") photoUrl = upload.url;
    else photoLost = true;
  }

  const { error } = await supabase
    .from("incidents")
    .insert({
      id: report.id,
      description: report.description,
      zone_id: report.zoneId,
      pos_x: report.position?.x ?? null,
      pos_y: report.position?.y ?? null,
      photo_url: photoUrl,
      reported_by: report.reportedBy,
      reported_at: report.reportedAt,
    })
    .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
  if (!error || error.code === DUPLICATE_KEY) return { status: "trimis", photoLost };
  return { status: INVALID_DATA.test(error.code ?? "") ? "respins" : "reincearca", photoLost };
}

async function toLocalIncident(report: OutboxReport): Promise<Incident> {
  const photo = report.hasPhoto ? await readPhoto(report.id).catch(() => null) : null;
  return {
    id: report.id,
    description: report.description,
    zoneId: report.zoneId,
    position: report.position ?? null,
    photoUrl: photo ? URL.createObjectURL(photo) : report.photoUrl,
    reportedBy: report.reportedBy,
    status: "raportat",
    triage: null,
    teamId: null,
    history: [{ at: report.reportedAt, status: "raportat", actor: report.reportedBy }],
  };
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [incidents, setIncidents] = useState<Incident[]>(supabase ? [] : DEMO_INCIDENTS);
  const { events, add, setPaused: setJournalPaused } = useOpsEvents();
  const [loading, setLoading] = useState(supabase !== null);
  const [online, setOnline] = useState(true);
  const [simulatedOffline, setSimulatedOfflineState] = useState(false);
  const [fresh, setFresh] = useState(supabase === null);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const contactAt = useRef<string | null>(null);
  const reachable = useRef(false);
  const paused = useRef(false);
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
    if (!supabase || paused.current) return Promise.resolve();
    if (refreshing.current) return refreshing.current;
    const client = supabase;
    changesDuringRefresh.current = [];

    async function load() {
      const startedAt = new Date().toISOString();
      const { data, error: loadError } = await loadAllPages<IncidentRow, unknown>((from, to) =>
        client
          .from("incidents")
          .select(COLUMNS)
          .order("reported_at", { ascending: false })
          .order("id")
          .range(from, to)
          .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT)),
      );
      setLoading(false);
      setOnline(!loadError);
      reachable.current = !loadError;
      if (loadError || paused.current) {
        setSyncedAt(contactAt.current);
        return;
      }
      contactAt.current = startedAt;
      setSyncedAt(startedAt);
      setFresh(true);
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
      while (next && !paused.current) {
        if (!supabase) apply({ type: "save", incident: await toLocalIncident(next) });
        const { status, photoLost } = supabase
          ? await sendReport(next)
          : { status: "trimis" as const, photoLost: false };
        if (status === "reincearca") return;
        if (status === "trimis" && photoLost) setError("Raportul s-a trimis, dar fără poză.");
        if (status === "respins") {
          rejected.current.add(next.id);
          setError("Un raport nu a fost acceptat. Verifică descrierea și trimite-l din nou.");
        }
        removeFromOutbox(next.id);
        if (next.hasPhoto) await deletePhoto(next.id).catch(() => undefined);
        next = readOutbox()[0];
      }
    }

    sending.current = send().finally(() => {
      sending.current = null;
    });
    return sending.current;
  }, [apply]);

  const sync = useCallback(() => {
    void refresh();
    void sendPending();
  }, [refresh, sendPending]);

  function setSimulatedOffline(value: boolean) {
    paused.current = value;
    setSimulatedOfflineState(value);
    setJournalPaused(value);
    setSyncedAt(contactAt.current);
    if (value) return;
    if (supabase) setFresh(false);
    sync();
  }

  // La deschidere arătăm imediat ultimele date de pe dispozitiv, până răspunde serverul.
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    void readCopy<Incident>(COPY_KEY).then((copy) => {
      if (cancelled || !copy || contactAt.current) return;
      contactAt.current = copy.savedAt;
      setSyncedAt(copy.savedAt);
      setIncidents((current) => current.reduce((list, incident) => applyChange(list, { type: "save", incident }), copy.items));
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!supabase || !fresh) return;
    const save = () => {
      if (contactAt.current) void writeCopy(COPY_KEY, { savedAt: contactAt.current, items: incidentsToKeep(incidents) });
    };
    const soon = setTimeout(save, COPY_DELAY);
    const often = setInterval(save, COPY_REFRESH);
    return () => {
      clearTimeout(soon);
      clearInterval(often);
    };
  }, [fresh, incidents]);

  useEffect(() => {
    if (!supabase) {
      void sendPending();
      return;
    }
    const client = supabase;
    let subscribed = false;

    function handleOffline() {
      reachable.current = false;
      setSyncedAt(contactAt.current);
      setOnline(false);
    }

    function handleVisibility() {
      if (document.visibilityState === "visible") sync();
    }

    const channel = client
      .channel("incidents")
      .on<IncidentRow>("postgres_changes", { event: "*", schema: "public", table: "incidents" }, (payload) => {
        if (paused.current) return;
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
      if (!subscribed || !reachable.current) void refresh();
      else if (!paused.current) contactAt.current = new Date().toISOString();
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
  }, [apply, refresh, sendPending, sync]);

  async function change(
    incidentId: string,
    from: IncidentStatus,
    to: IncidentStatus,
    fields: { triage?: Triage; teamId?: string },
  ) {
    setError(null);
    if (paused.current) {
      setError("Ești offline. Schimbarea statusului are nevoie de internet.");
      return false;
    }

    if (!supabase) {
      const incident = incidents.find((item) => item.id === incidentId);
      if (incident?.status !== from) return false;
      const teamId = fields.teamId ?? incident.teamId;
      const analyst = fields.triage?.source === "manual" ? "Manager" : "AI";
      const actor = to === "analizat" ? analyst : to === "aprobat" ? "Manager" : teamName(teamId);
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

    const update = supabase
      .from("incidents")
      .update({
        status: to,
        ...(fields.triage && { triage: fields.triage }),
        ...(fields.teamId && { team_id: fields.teamId }),
      })
      .eq("id", incidentId)
      .eq("status", from);
    // Echipa începe și închide doar sarcina pe care o vede: directorul o poate muta între timp la alta.
    const shownTeam = fields.triage || fields.teamId ? null : incidents.find((item) => item.id === incidentId)?.teamId;
    const { data, error: updateError } = await (shownTeam ? update.eq("team_id", shownTeam) : update)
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
    if (row?.status === to && (!fields.teamId || row.team_id === fields.teamId) && (!shownTeam || row.team_id === shownTeam)) return true;
    setError("Altcineva a actualizat deja acest incident.");
    return false;
  }

  async function reportIncident(report: IncidentReport, photo?: Blob | null): Promise<ReportResult> {
    setError(null);
    const compressed = photo ? await compressPhoto(photo).catch(() => null) : null;
    if (photo && !compressed) setError("Poza nu a putut fi citită. Raportul pleacă fără ea.");

    const hasPhoto = compressed
      ? await savePhoto(report.id, compressed).then(
          () => true,
          () => false,
        )
      : false;
    if (compressed && !hasPhoto) setError("Poza nu a putut fi salvată. Raportul pleacă fără ea.");
    addToOutbox({ ...report, hasPhoto });
    await sendPending();
    if (rejected.current.has(report.id)) return "respins";
    return readOutbox().some((item) => item.id === report.id) ? "in_asteptare" : "trimis";
  }

  async function unlockDirector(code: string) {
    if (!supabase) return "ok" as const;
    const { error: checkError } = await supabase.rpc("director_check", { code }).abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
    if (checkError) return checkError.code === WRONG_CODE ? ("gresit" as const) : ("fara_raspuns" as const);
    directorCode.write(code);
    return "ok" as const;
  }

  /** Mesajul pentru o cerere de director refuzată. Un cod schimbat între timp se cere din nou. */
  function directorFailed(code: string | undefined) {
    if (code === WRONG_CODE) directorCode.write(null);
    setError(
      code === WRONG_CODE
        ? "Codul de director nu mai e valabil. Introdu-l din nou."
        : INVALID_DATA.test(code ?? "")
          ? "Datele incidentului sunt incomplete."
          : "Modificarea nu s-a salvat. Verifică internetul și încearcă din nou.",
    );
    return false;
  }

  async function directorSave(incident: Incident, input: DirectorDraft) {
    setError(null);
    if (paused.current) {
      setError("Ești offline. Modificarea are nevoie de internet.");
      return false;
    }
    const draft = cleanDraft(input);
    let saved = applyDraft(incident, draft, new Date().toISOString());
    if (supabase) {
      const { data, error: saveError } = await supabase
        .rpc("director_update_incident", {
          code: directorCode.getSnapshot() ?? "",
          incident_id: incident.id,
          expected_steps: incident.history.length,
          new_description: draft.description,
          new_zone_id: draft.zoneId,
          new_triage: draft.triage,
          new_status: draft.status,
          new_team_id: draft.teamId,
        })
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
      if (saveError) return directorFailed(saveError.code);
      const row = (data as IncidentRow[])[0];
      if (!row) {
        void refresh();
        setError("Incidentul s-a schimbat între timp. Verifică starea nouă și încearcă din nou.");
        return false;
      }
      saved = fromRow(row);
    }
    apply({ type: "save", incident: saved });

    const log = (teamId: string | null, decision: string) =>
      add({ incident_id: incident.id, kind: "manager_decision", team_id: teamId, actor: DIRECTOR, payload: { decision, team_id: teamId } });
    const { recall, send } = teamChanges(incident, saved, events);
    await log(null, "DIRECTOR_EDIT");
    for (const teamId of recall) await log(teamId, RECALL);
    if (send) {
      await log(send, "APPROVE");
      await add(teamPing(saved, send, DIRECTOR, "assigned"));
    }
    return true;
  }

  async function directorDelete(incidentIds: string[]) {
    setError(null);
    if (paused.current) {
      setError("Ești offline. Ștergerea are nevoie de internet.");
      return false;
    }
    if (supabase) {
      const { error: deleteError } = await supabase
        .rpc("director_delete_incidents", { code: directorCode.getSnapshot() ?? "", incident_ids: incidentIds })
        .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
      if (deleteError) return directorFailed(deleteError.code);
    }
    for (const id of incidentIds) apply({ type: "delete", id });
    return true;
  }

  const namedIncidents = useMemo(() => {
    // o singură trecere prin jurnal, nu câte una pentru fiecare incident
    const decisions = new Map<string, OpsEvent[]>();
    for (const event of events) {
      if (event.kind !== "manager_decision") continue;
      const known = decisions.get(event.incident_id);
      if (known) known.push(event);
      else decisions.set(event.incident_id, [event]);
    }
    return incidents.map((incident) => withDecisionNames(incident, decisions.get(incident.id) ?? []));
  }, [incidents, events]);

  const store: IncidentStore = {
    incidents: namedIncidents,
    pendingReports,
    loading,
    online: online && !simulatedOffline,
    fresh,
    syncedAt,
    simulatedOffline,
    setSimulatedOffline,
    sync,
    error,
    live: supabase !== null,
    reportIncident,
    saveTriage: (incidentId, triage) => change(incidentId, "raportat", "analizat", { triage }),
    approve: (incidentId, teamId) => change(incidentId, "analizat", "aprobat", { teamId }),
    setTeamStatus: (incidentId, status) =>
      change(incidentId, status === "in_lucru" ? "aprobat" : "in_lucru", status, {}),
    unlockDirector,
    directorSave,
    directorDelete,
  };

  return <IncidentContext.Provider value={store}>{children}</IncidentContext.Provider>;
}

export function useIncidents() {
  const store = useContext(IncidentContext);
  if (!store) throw new Error("useIncidents trebuie folosit în interiorul IncidentProvider");
  return store;
}
