import { serializeAdminCustomer } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { setGoogleReview } from "@/lib/loyalty";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({ hasLeftGoogleReview: z.boolean() });

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Valeur d'avis Google invalide.", 400);
  }
  try {
    const customer = await setGoogleReview(id, parsed.data.hasLeftGoogleReview);
    return Response.json({ customer: serializeAdminCustomer(customer) });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Impossible de mettre à jour l'avis.", status);
  }
}
