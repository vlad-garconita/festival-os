"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { IncidentView } from "./[id]/incident-view";

// Pagina din aplicația de iPhone (vezi docs/IPHONE_APP.md).
// Id-ul vine ca parametru: fișierele statice nu pot avea adrese dinamice.
function ById() {
  const id = useSearchParams().get("id") ?? "";
  return <IncidentView key={id} incidentId={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <ById />
    </Suspense>
  );
}
