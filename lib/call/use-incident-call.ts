"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { releaseMicrophone, takeMicrophone } from "@/lib/audio-session";
import { newIncidentId } from "@/lib/id";
import { apiJson } from "@/lib/native";
import { supabase } from "@/lib/supabase";
import { explainMicrophoneError, type MicrophoneProblem } from "./microphone";

// Apel vocal de incident: audio REAL prin WebRTC, peer-to-peer (mesh), potrivit pentru câteva echipe.
// Semnalizarea (oferte, răspunsuri, candidați ICE) și lista de participanți trec prin Supabase Realtime
// (broadcast + presence) pe canalul `call:<incidentId>`. Supabase NU transportă audio: audio-ul merge
// direct între telefoane (sau printr-un server TURN, dacă e configurat).
//
// Camera nu are „gazdă”: oricine autorizat intră oricând, fără să repornească apelul și fără
// să deconecteze pe cineva (managerul / directorul intră ca orice participant nou).

export type CallRole = "director" | "manager" | "team_lead" | "staff";

export interface CallIdentity {
  name: string;
  role: CallRole;
  teamId: string | null;
  label: string; // ex. „Securitate Intrări” sau „Director operațional”
}

export interface CallParticipant extends CallIdentity {
  id: string;
  joinedAt: string;
  muted: boolean;
  self: boolean;
  connection: RTCPeerConnectionState | "self";
}

export type CallStatus = "idle" | "requesting_mic" | "connecting" | "connected" | "error";

interface PresencePayload extends CallIdentity {
  joinedAt: string;
  muted: boolean;
}

interface Signal {
  from: string;
  to: string;
  kind: "offer" | "answer" | "ice" | "bye";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  pendingIce: RTCIceCandidateInit[];
}

const FALLBACK_ICE: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

async function loadIceServers(): Promise<RTCIceServer[]> {
  try {
    const data = await apiJson<{ iceServers?: RTCIceServer[] }>("/api/call/ice");
    return data.iceServers?.length ? data.iceServers : FALLBACK_ICE;
  } catch {
    return FALLBACK_ICE;
  }
}

export function callSupported() {
  return Boolean(supabase) && typeof window !== "undefined" && "RTCPeerConnection" in window;
}

export function useIncidentCall(incidentId: string, identity: CallIdentity | null) {
  const [myId] = useState(() => newIncidentId().slice(0, 16));
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micProblem, setMicProblem] = useState<MicrophoneProblem | null>(null);
  const [listening, setListening] = useState(false);
  const [presence, setPresence] = useState<Record<string, PresencePayload>>({});
  const [connections, setConnections] = useState<Record<string, RTCPeerConnectionState>>({});
  const [muted, setMuted] = useState(false);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const localStream = useRef<MediaStream | null>(null);
  const iceServers = useRef<RTCIceServer[]>(FALLBACK_ICE);
  const joined = useRef(false);
  const identityRef = useRef(identity);
  const mutedRef = useRef(false);
  // Ora intrării se fixează o dată la `join`: Mut / reconectare nu resetează durata sau ordinea.
  const joinedAtRef = useRef<string | null>(null);
  const meter = useRef<{ ctx: AudioContext; analysers: Map<string, AnalyserNode> } | null>(null);

  useEffect(() => {
    identityRef.current = identity;
  }, [identity]);

  const send = useCallback((signal: Omit<Signal, "from">) => {
    void channelRef.current?.send({ type: "broadcast", event: "signal", payload: { ...signal, from: myId } });
  }, [myId]);

  const watchLevel = useCallback((id: string, stream: MediaStream) => {
    if (!meter.current) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      meter.current = { ctx: new Ctor(), analysers: new Map() };
    }
    const { ctx, analysers } = meter.current;
    void ctx.resume().catch(() => undefined);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    analysers.set(id, analyser);
  }, []);

  const closePeer = useCallback((id: string) => {
    const peer = peers.current.get(id);
    if (!peer) return;
    peer.pc.close();
    peer.audio.srcObject = null;
    peer.audio.remove();
    peers.current.delete(id);
    meter.current?.analysers.delete(id);
    setConnections((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const createPeer = useCallback(
    (id: string) => {
      const existing = peers.current.get(id);
      if (existing) return existing;
      const pc = new RTCPeerConnection({ iceServers: iceServers.current });
      const audio = document.createElement("audio");
      audio.autoplay = true;
      audio.setAttribute("playsinline", "");
      audio.hidden = true;
      document.body.appendChild(audio);
      const peer: Peer = { pc, audio, pendingIce: [] };
      peers.current.set(id, peer);

      if (localStream.current) localStream.current.getTracks().forEach((track) => pc.addTrack(track, localStream.current!));
      // Fără microfon: cerem doar sunetul celuilalt. Cel care răspunde la o ofertă nu are nevoie de asta.
      else if (myId < id) pc.addTransceiver("audio", { direction: "recvonly" });
      pc.onicecandidate = (event) => {
        if (event.candidate) send({ to: id, kind: "ice", candidate: event.candidate.toJSON() });
      };
      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        audio.srcObject = stream;
        void audio.play().catch(() => undefined);
        watchLevel(id, stream);
      };
      pc.onconnectionstatechange = () => {
        setConnections((current) => ({ ...current, [id]: pc.connectionState }));
        // Rețea schimbată / legătură căzută: inițiatorul renegociază cu ICE restart.
        if (pc.connectionState === "failed" && myId < id) {
          pc.restartIce();
          void pc.createOffer({ iceRestart: true }).then(async (offer) => {
            await pc.setLocalDescription(offer);
            send({ to: id, kind: "offer", sdp: offer });
          });
        }
      };
      return peer;
    },
    [myId, send, watchLevel],
  );

  const call = useCallback(
    async (id: string) => {
      const { pc } = createPeer(id);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send({ to: id, kind: "offer", sdp: offer });
    },
    [createPeer, send],
  );

  const onSignal = useCallback(
    async (signal: Signal) => {
      if (signal.to !== myId || !joined.current) return;
      if (signal.kind === "bye") return closePeer(signal.from);
      const peer = createPeer(signal.from);
      const { pc } = peer;
      try {
        if (signal.kind === "offer" && signal.sdp) {
          await pc.setRemoteDescription(signal.sdp);
          for (const candidate of peer.pendingIce.splice(0)) await pc.addIceCandidate(candidate).catch(() => undefined);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          send({ to: signal.from, kind: "answer", sdp: answer });
        } else if (signal.kind === "answer" && signal.sdp) {
          await pc.setRemoteDescription(signal.sdp);
          for (const candidate of peer.pendingIce.splice(0)) await pc.addIceCandidate(candidate).catch(() => undefined);
        } else if (signal.kind === "ice" && signal.candidate) {
          if (pc.remoteDescription) await pc.addIceCandidate(signal.candidate).catch(() => undefined);
          else peer.pendingIce.push(signal.candidate);
        }
      } catch {
        // o negociere ratată se reface la următoarea sincronizare a prezenței
      }
    },
    [closePeer, createPeer, myId, send],
  );

  const track = useCallback(async () => {
    const who = identityRef.current;
    if (!who || !channelRef.current) return;
    joinedAtRef.current ??= new Date().toISOString();
    await channelRef.current.track({ ...who, joinedAt: joinedAtRef.current, muted: mutedRef.current } satisfies PresencePayload);
  }, []);

  // Canalul rămâne deschis cât e deschis ecranul: vezi cine e în apel înainte să intri.
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    const channel = client.channel(`call:${incidentId}`, {
      config: { broadcast: { self: false }, presence: { key: myId } },
    });
    channelRef.current = channel;

    channel
      .on("broadcast", { event: "signal" }, ({ payload }) => void onSignal(payload as Signal))
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PresencePayload>();
        const flat: Record<string, PresencePayload> = {};
        for (const [key, metas] of Object.entries(state)) if (metas[0]) flat[key] = metas[0];
        setPresence(flat);
        if (!joined.current) return;
        for (const id of Object.keys(flat)) {
          if (id !== myId && !peers.current.has(id) && myId < id) void call(id);
        }
        for (const id of [...peers.current.keys()]) if (!flat[id]) closePeer(id);
      })
      .on("presence", { event: "join" }, ({ key, newPresences }) => {
        const who = newPresences[0] as unknown as PresencePayload | undefined;
        if (!who || key === myId || !joined.current) return;
        const authority = who.role === "director" || who.role === "manager";
        setNotice(authority ? `${who.label} (${who.name}) a intrat în apel` : `${who.name} · ${who.label} a intrat`);
      })
      .subscribe((state) => {
        // La reconectarea canalului ne anunțăm din nou prezența, fără să închidem apelul.
        if (state === "SUBSCRIBED" && joined.current) void track();
      });

    return () => {
      void client.removeChannel(channel);
      channelRef.current = null;
    };
  }, [call, closePeer, incidentId, myId, onSignal, track]);

  // Nivelul audio → cine vorbește acum.
  useEffect(() => {
    if (status !== "connected") return;
    const buffer = new Uint8Array(256);
    const timer = setInterval(() => {
      const analysers = meter.current?.analysers;
      if (!analysers) return;
      let loudest: string | null = null;
      let max = 0;
      for (const [id, analyser] of analysers) {
        if (id === myId && mutedRef.current) continue;
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const value of buffer) sum += (value - 128) ** 2;
        const rms = Math.sqrt(sum / buffer.length);
        if (rms > max) {
          max = rms;
          loudest = id;
        }
      }
      setSpeaking(max > 6 ? loudest : null);
    }, 250);
    return () => clearInterval(timer);
  }, [myId, status]);

  const leave = useCallback(async () => {
    joined.current = false;
    joinedAtRef.current = null;
    // Fără anunț, cine reintră imediat rămâne legat de conexiunea veche la ceilalți și nu se mai aude.
    for (const id of [...peers.current.keys()]) {
      send({ to: id, kind: "bye" });
      closePeer(id);
    }
    localStream.current?.getTracks().forEach((item) => item.stop());
    localStream.current = null;
    releaseMicrophone("apel");
    meter.current?.analysers.clear();
    await channelRef.current?.untrack();
    setStatus("idle");
    setListening(false);
    setSpeaking(null);
  }, [closePeer, send]);

  const connect = useCallback(async () => {
    setStatus("connecting");
    iceServers.current = await loadIceServers();
    joined.current = true;
    await track();
    // Ceilalți ne văd în presence; noi îi sunăm pe cei cu id mai mare (evită ofertele simultane).
    const state = channelRef.current?.presenceState<PresencePayload>() ?? {};
    for (const id of Object.keys(state)) if (id !== myId && myId < id) void call(id);
    setStatus("connected");
  }, [call, myId, track]);

  const join = useCallback(async ({ listenOnly = false }: { listenOnly?: boolean } = {}) => {
    setError(null);
    setMicProblem(null);
    if (!supabase) return setError("Apelurile au nevoie de Supabase (lipsește configurarea).");
    if (listenOnly) {
      mutedRef.current = true;
      setMuted(true);
      setListening(true);
      return connect();
    }
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setStatus("error");
      return setError("Microfonul merge doar pe HTTPS. Deschide aplicația prin https:// (Vercel sau `npm run dev -- --experimental-https`).");
    }
    setStatus("requesting_mic");
    takeMicrophone("apel");
    try {
      localStream.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
    } catch (cause) {
      releaseMicrophone("apel");
      setStatus("error");
      return setMicProblem(await explainMicrophoneError(cause));
    }
    // O intrare anterioară fără microfon a lăsat starea pe mut.
    mutedRef.current = false;
    setMuted(false);
    localStream.current.getAudioTracks().forEach((item) => (item.enabled = !mutedRef.current));
    watchLevel(myId, localStream.current);
    return connect();
  }, [connect, myId, watchLevel]);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    localStream.current?.getAudioTracks().forEach((item) => (item.enabled = !next));
    if (joined.current) void track();
  }, [track]);

  // Rețeaua telefonului s-a schimbat (Wi-Fi ↔ date mobile): refacem legăturile.
  useEffect(() => {
    const onOnline = () => {
      for (const [id, peer] of peers.current) {
        if (myId < id && peer.pc.connectionState !== "connected") {
          peer.pc.restartIce();
          void peer.pc.createOffer({ iceRestart: true }).then(async (offer) => {
            await peer.pc.setLocalDescription(offer);
            send({ to: id, kind: "offer", sdp: offer });
          });
        }
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [myId, send]);

  // Ieșire curată la închiderea ecranului.
  useEffect(() => () => void leave(), [leave]);

  const participants: CallParticipant[] = Object.entries(presence)
    .map(([id, meta]) => ({
      ...meta,
      id,
      self: id === myId,
      connection: id === myId ? ("self" as const) : (connections[id] ?? "new"),
    }))
    .sort((a, b) => a.joinedAt.localeCompare(b.joinedAt));

  const startedAt = participants[0]?.joinedAt ?? null;

  return {
    myId,
    status,
    error,
    micProblem,
    listening,
    participants,
    muted,
    speaking,
    notice,
    clearNotice: () => setNotice(null),
    startedAt,
    join,
    leave,
    toggleMute,
  };
}
