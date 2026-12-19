import { Suspense } from "react";
import { CardClient } from "./CardClient";

export default async function CardPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <Suspense fallback={<div className="p-8 text-center">Chargement de votre carte…</div>}>
      <CardClient token={token} />
    </Suspense>
  );
}
