import { serializeAdminCustomer } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { getCustomerById, redeemReward } from "@/lib/loyalty";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({
  customerId: z.string().min(1),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Client invalide.", 400);
  }
  const customer = await getCustomerById(parsed.data.customerId);
  if (!customer) return jsonError("Client introuvable.", 404);
  if (!customer.pendingEleventhVisit && !(customer.stamps >= 10 && customer.rewardsAvailable > 0)) {
    return jsonError("Aucun 11e passage n'est en attente pour ce client.", 400);
  }
  try {
    const updated = await redeemReward(customer.id);
    return Response.json({ customer: serializeAdminCustomer(updated) });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Confirmation impossible.", status);
  }
}
