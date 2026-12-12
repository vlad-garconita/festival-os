"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DEMO_INCIDENTS } from "@/lib/mock-data";
import { teamName } from "@/lib/labels";
import type { Incident, IncidentStatus } from "@/lib/types";

interface IncidentStore {
  incidents: Incident[];
  approve: (incidentId: string, teamId: string) => void;
  setTeamStatus: (incidentId: string, status: "in_lucru" | "rezolvat") => void;
}

const IncidentContext = createContext<IncidentStore | null>(null);

function withStatus(incident: Incident, status: IncidentStatus, actor: string): Incident {
  return {
    ...incident,
    status,
    history: [...incident.history, { at: new Date().toISOString(), status, actor }],
  };
}

export function IncidentProvider({ children }: { children: ReactNode }) {
  const [incidents, setIncidents] = useState(DEMO_INCIDENTS);

  function approve(incidentId: string, teamId: string) {
    setIncidents((current) =>
      current.map((incident) =>
        incident.id === incidentId && incident.status === "analizat"
          ? { ...withStatus(incident, "aprobat", "Manager"), teamId }
          : incident,
      ),
    );
  }

  function setTeamStatus(incidentId: string, status: "in_lucru" | "rezolvat") {
    const requiredStatus = status === "in_lucru" ? "aprobat" : "in_lucru";
    setIncidents((current) =>
      current.map((incident) =>
        incident.id === incidentId && incident.status === requiredStatus
          ? withStatus(incident, status, teamName(incident.teamId))
          : incident,
      ),
    );
  }

  return (
    <IncidentContext.Provider value={{ incidents, approve, setTeamStatus }}>
      {children}
    </IncidentContext.Provider>
  );
}

export function useIncidents() {
  const store = useContext(IncidentContext);
  if (!store) throw new Error("useIncidents trebuie folosit în interiorul IncidentProvider");
  return store;
}
