import { Suspense } from "react";
import { AdminClient } from "./AdminClient";

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center">Chargement de l&apos;admin…</div>}>
      <AdminClient />
    </Suspense>
  );
}
