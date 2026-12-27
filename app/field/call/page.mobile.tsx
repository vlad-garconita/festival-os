"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FieldCall } from "./[id]/field-call";

// Pagina din aplicația de iPhone (vezi docs/IPHONE_APP.md).
// Id-ul vine ca parametru: fișierele statice nu pot avea adrese dinamice.
function ById() {
  const id = useSearchParams().get("id") ?? "";
  return <FieldCall key={id} incidentId={id} />;
}

export default function Page() {
  return (
    <Suspense>
      <ById />
    </Suspense>
  );
}
