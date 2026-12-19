import { Suspense } from "react";
import { ScanClient } from "./ScanClient";

export default function ScanPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Chargement du scan…</div>}>
      <ScanClient />
    </Suspense>
  );
}
