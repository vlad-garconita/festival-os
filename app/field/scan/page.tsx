import { Suspense } from "react";
import { BraceletScanner } from "./bracelet-scanner";

export default function FieldScanPage() {
  return (
    <Suspense>
      <BraceletScanner />
    </Suspense>
  );
}
