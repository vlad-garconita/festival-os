"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { eventsToKeep, readCopy, writeCopy } from "@/lib/local-copy";
import { newIncidentId } from "@/lib/id";
import { loadAllPages, PAGE } from "@/lib/pages";
import { supabase } from "@/lib/supabase";

// Jurnalul operațional (tabela incident_events): notificări, confirmări de livrare, răspunsuri,
// preluări, mesaje, decizii ale managerului și rulări AI.
// Dacă tabela nu există încă în Supabase (migrarea 20261212130000 neaplicată) sau nu există Supabase,
// jurnalul trece AUTOMAT pe o copie locală (localStorage + BroadcastChannel): merge între tab-urile
// aceluiași browser, nu între telefon și laptop. Interfața spune clar în ce mod e.

export type OpsEventKind = "ai_analysis" | "manager_decision" | "ping" | "ack" | "response" | "claim" | "message";
// SOSIT = echipa a ajuns la incident (pasul CREW_ARRIVED din dispecerat).
export type StaffAnswer = "POT" | "NU_POT" | "OCUPAT" | "INTARIRI" | "SOSIT";

export interface OpsEvent {
  id: string;
  incident_id: string;
  kind: OpsEventKind;
  team_id: string | null;
  actor: string;
  payload: Record<string, unknown>;
  created_at: string;
}

/** Unde a ajuns o scriere: pe server, doar pe telefon (pleacă singură), refuzată de server sau deloc. */
export type WriteResult = "trimis" | "pe_telefon" | "respins" | "nesalvat";

export type EventsMode = "supabase" | "local" | "loading";

interface EventsStore {
  /** ce e valabil acum: fără chemările și răspunsurile echipelor retrase între timp de director */
  events: OpsEvent[];
  /** tot jurnalul, pentru Istoric */
  log: OpsEvent[];
  mode: EventsMode;
  pendingWrites: number;
  add: (event: Omit<OpsEvent, "id" | "created_at"> & { id?: string }) => Promise<WriteResult>;
  /** „Simulează offline”: nimic nu mai pleacă și nu mai vine până la reluare */
  setPaused: (paused: boolean) => void;
}

const LOCAL_KEY = "festival-os.field.events";
const OUTBOX_KEY = "festival-os.field.events-outbox";
const CHANNEL = "festival-os-events";
const MISSING_TABLE = new Set(["PGRST205", "42P01"]);
// Date refuzate definitiv, de exemplu pentru un incident șters. Reîncercarea nu ajută.
const REJECTED = /^(22|23)/;
const RETRY_MS = 5000;
const REQUEST_TIMEOUT = 8000;
const DUPLICATE_KEY = "23505"; // a ajuns deja pe server
const COPY_KEY = "events";
const COPY_DELAY = 1000;

function readList(key: string): OpsEvent[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(parsed) ? (parsed as OpsEvent[]) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: OpsEvent[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list.slice(-500)));
    return true;
  } catch {
    return false;
  }
}

const isRefused = (code: string | undefined) => REJECTED.test(code ?? "") && code !== DUPLICATE_KEY;

function merge(current: OpsEvent[], incoming: OpsEvent[]) {
  const byId = new Map(current.map((event) => [event.id, event]));
  for (const event of incoming) byId.set(event.id, event);
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export const EventsContext = createContext<EventsStore | null>(null);

export function OpsEventsProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<OpsEvent[]>([]);
  const [mode, setMode] = useState<EventsMode>(supabase ? "loading" : "local");
  const [pendingWrites, setPendingWrites] = useState(0);
  const modeRef = useRef(mode);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const paused = useRef(false);
  const resume = useRef<() => void>(() => undefined);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const switchToLocal = useCallback(() => {
    modeRef.current = "local";
    setMode("local");
    // Ce aștepta să plece spre server rămâne în copia locală.
    writeList(LOCAL_KEY, merge(readList(LOCAL_KEY), readList(OUTBOX_KEY)));
    writeList(OUTBOX_KEY, []);
    setPendingWrites(0);
    setEvents((current) => merge(current, readList(LOCAL_KEY)));
  }, []);

  /** Scrierea a primit un răspuns clar de la server. Una refuzată dispare și de pe ecran. */
  const settle = useCallback((id: string, refused: boolean) => {
    writeList(
      OUTBOX_KEY,
      readList(OUTBOX_KEY).filter((item) => item.id !== id),
    );
    setPendingWrites(readList(OUTBOX_KEY).length);
    if (refused) setEvents((current) => current.filter((item) => item.id !== id));
  }, []);

  // Trimite înregistrările scrise cât timp nu era internet (id-ul e generat local: fără duplicate).
  const flush = useCallback(async () => {
    if (!supabase || modeRef.current !== "supabase") return;
    const outbox = readList(OUTBOX_KEY);
    for (const event of outbox) {
      if (paused.current) break;
      const { error } = await supabase.from("incident_events").insert(event).abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
      if (error && !REJECTED.test(error.code ?? "")) break;
      settle(event.id, isRefused(error?.code));
    }
    setPendingWrites(readList(OUTBOX_KEY).length);
  }, [settle]);

  useEffect(() => {
    const channel = "BroadcastChannel" in window ? new BroadcastChannel(CHANNEL) : null;
    channelRef.current = channel;
    const onLocal = () => {
      if (modeRef.current === "local") setEvents((current) => merge(current, readList(LOCAL_KEY)));
    };
    channel?.addEventListener("message", onLocal);
    window.addEventListener("storage", onLocal);

    resume.current = switchToLocal;
    if (!supabase) {
      // Citim copia locală după montare (localStorage nu există la randarea pe server).
      void Promise.resolve().then(switchToLocal);
      return () => {
        channel?.close();
        window.removeEventListener("storage", onLocal);
      };
    }

    const client = supabase;
    let cancelled = false;
    let subscribed = false;
    // Până răspunde serverul arătăm copia de pe dispozitiv și ce n-a plecat încă. `mode` rămâne „loading”.
    let copied = new Set<string>();
    void readCopy<OpsEvent>(COPY_KEY).then((copy) => {
      if (cancelled) return;
      const waiting = readList(OUTBOX_KEY);
      setPendingWrites(waiting.length);
      const saved = modeRef.current === "loading" && copy ? copy.items : [];
      copied = new Set(saved.map((event) => event.id));
      setEvents((current) => merge(merge(saved, current), waiting));
    });
    async function load() {
      if (paused.current) return;
      const { data, error } = await client
        .from("incident_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(PAGE)
        .abortSignal(AbortSignal.timeout(8000));
      if (cancelled || paused.current) return;
      if (error && MISSING_TABLE.has(error.code ?? "")) return switchToLocal();
      if (error) return; // rețea: reîncercăm la următorul interval
      // Jurnalul e mai lung de o pagină: pentru incidentele deschise avem nevoie de tot, altfel dispar trasee și răspunsuri.
      const older = data.length < PAGE ? null : await loadAllPages<OpsEvent & { incidents?: unknown }, unknown>((from, to) =>
        client
          .from("incident_events")
          .select("*, incidents!inner(status)")
          .neq("incidents.status", "rezolvat")
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to)
          .abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT)),
      );
      if (cancelled) return;
      const open = (older?.data ?? []).map((row) => {
        const event = { ...row };
        delete event.incidents;
        return event;
      });
      setMode("supabase");
      modeRef.current = "supabase";
      // Ce s-a scris local înainte (offline) rămâne vizibil până ajunge pe server.
      const fromCopy = copied;
      copied = new Set();
      setEvents((current) => merge(merge(current.filter((event) => !fromCopy.has(event.id)), [...open, ...(data as OpsEvent[])]), readList(OUTBOX_KEY)));
      void flush();
    }

    const realtime = client
      .channel("incident_events")
      .on<OpsEvent>("postgres_changes", { event: "INSERT", schema: "public", table: "incident_events" }, (payload) => {
        if (!paused.current) setEvents((current) => merge(current, [payload.new]));
      })
      .subscribe((status) => {
        subscribed = status === "SUBSCRIBED";
        // La (re)conectare recuperăm ce s-a scris cât timp legătura live era căzută.
        if (subscribed && modeRef.current === "supabase") void load();
      });

    resume.current = () => void (modeRef.current === "local" ? switchToLocal() : load());
    void load();
    const retry = setInterval(() => {
      if (modeRef.current === "loading" || (modeRef.current === "supabase" && !subscribed)) void load();
      else void flush();
    }, RETRY_MS);
    window.addEventListener("online", flush);

    return () => {
      cancelled = true;
      clearInterval(retry);
      channel?.close();
      window.removeEventListener("storage", onLocal);
      window.removeEventListener("online", flush);
      void client.removeChannel(realtime);
    };
  }, [flush, switchToLocal]);

  const add = useCallback<EventsStore["add"]>(
    async (input) => {
      const event: OpsEvent = { ...input, id: input.id ?? newIncidentId(), created_at: new Date().toISOString() };
      setEvents((current) => merge(current, [event]));

      if (!paused.current && (modeRef.current === "local" || !supabase)) {
        const saved = writeList(LOCAL_KEY, merge(readList(LOCAL_KEY), [event]));
        channelRef.current?.postMessage("changed");
        return saved ? "trimis" : "nesalvat";
      }
      // Întâi pe telefon, apoi pe server: dacă aplicația se închide la mijloc, scrierea nu se pierde.
      const saved = writeList(OUTBOX_KEY, merge(readList(OUTBOX_KEY), [event]));
      const waiting = () => {
        setPendingWrites(readList(OUTBOX_KEY).length);
        return saved ? ("pe_telefon" as const) : ("nesalvat" as const);
      };
      if (paused.current || !supabase) return waiting();
      const { error } = await supabase.from("incident_events").insert(event).abortSignal(AbortSignal.timeout(REQUEST_TIMEOUT));
      if (error && !REJECTED.test(error.code ?? "")) return waiting();
      const refused = isRefused(error?.code);
      settle(event.id, refused);
      return refused ? "respins" : "trimis";
    },
    [settle],
  );

  const setPaused = useCallback((value: boolean) => {
    paused.current = value;
    if (!value) resume.current();
  }, []);

  useEffect(() => {
    if (mode !== "supabase") return;
    const timer = setTimeout(() => void writeCopy(COPY_KEY, { savedAt: new Date().toISOString(), items: eventsToKeep(events) }), COPY_DELAY);
    return () => clearTimeout(timer);
  }, [events, mode]);

  const current = useMemo(() => withoutRecalled(events), [events]);
  return <EventsContext.Provider value={{ events: current, log: events, mode, pendingWrites, add, setPaused }}>{children}</EventsContext.Provider>;
}

export function useOpsEvents() {
  const store = useContext(EventsContext);
  if (!store) throw new Error("useOpsEvents trebuie folosit în interiorul OpsEventsProvider");
  return store;
}

// ---------- Derivări folosite de ecrane ----------

/** Directorul a retras echipa de la incident: ce s-a întâmplat între ele înainte de asta nu mai contează. */
export const RECALL = "RECALL";

export function withoutRecalled(events: OpsEvent[]) {
  const recalledAt = new Map<string, number>();
  const key = (event: OpsEvent) => `${event.incident_id}:${event.team_id}`;
  events.forEach((event, index) => {
    if (event.kind === "manager_decision" && event.payload.decision === RECALL) recalledAt.set(key(event), index);
  });
  if (recalledAt.size === 0) return events;
  return events.filter(
    (event, index) => !["ping", "claim", "response"].includes(event.kind) || index > (recalledAt.get(key(event)) ?? -1),
  );
}

export function eventsFor(events: OpsEvent[], incidentId: string) {
  return events.filter((event) => event.incident_id === incidentId);
}

export function pingedTeamIds(events: OpsEvent[], incidentId: string) {
  return [...new Set(eventsFor(events, incidentId).filter((e) => e.kind === "ping" && e.team_id).map((e) => e.team_id!))];
}

// Ultimul răspuns de disponibilitate. SOSIT (sosirea) NU e un răspuns de disponibilitate: nu anulează
// o cerere de întăriri sau un refuz anterior. Sosirea se citește cu `hasArrived`.
export function lastAnswer(events: OpsEvent[], incidentId: string, teamId: string): StaffAnswer | null {
  const answers = eventsFor(events, incidentId).filter((e) => e.kind === "response" && e.team_id === teamId && e.payload.answer !== "SOSIT");
  return (answers.at(-1)?.payload.answer as StaffAnswer | undefined) ?? null;
}

export function declinedTeamIds(events: OpsEvent[], incidentId: string) {
  const teams = new Set(eventsFor(events, incidentId).filter((e) => e.kind === "response" && e.team_id).map((e) => e.team_id!));
  return [...teams].filter((teamId) => {
    const answer = lastAnswer(events, incidentId, teamId);
    return answer === "NU_POT" || answer === "OCUPAT";
  });
}

export function hasArrived(events: OpsEvent[], incidentId: string, teamId: string) {
  return eventsFor(events, incidentId).some((e) => e.kind === "response" && e.team_id === teamId && e.payload.answer === "SOSIT");
}

export function reinforcementsRequested(events: OpsEvent[], incidentId: string) {
  return eventsFor(events, incidentId).some((e) => e.kind === "response" && e.payload.answer === "INTARIRI");
}

export function deliveredTo(events: OpsEvent[], pingId: string) {
  return events.some((e) => e.kind === "ack" && e.payload.ping_id === pingId);
}

export function claimedBy(events: OpsEvent[], incidentId: string) {
  return [...new Set(eventsFor(events, incidentId).filter((e) => e.kind === "claim" && e.team_id).map((e) => e.team_id!))];
}

export function currentWave(events: OpsEvent[], incidentId: string) {
  const waves = eventsFor(events, incidentId)
    .filter((e) => e.kind === "ping")
    .map((e) => Number(e.payload.wave) || 1);
  return waves.length ? Math.max(...waves) : 0;
}
