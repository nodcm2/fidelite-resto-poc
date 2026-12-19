import {
  dispatchLinks,
  getOffer,
  listDeliveries,
  resolveAudience,
  serializeAdminCustomer,
} from "@/lib/admin";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const offer = await getOffer(id);
  if (!offer) return jsonError("Offre introuvable.", 404);
  const [audience, deliveries] = await Promise.all([resolveAudience(offer), listDeliveries(id)]);
  return Response.json({
    offer,
    recipients: audience.map((customer) => ({
      customer: serializeAdminCustomer(customer),
      ...dispatchLinks(customer, offer),
    })),
    deliveries,
  });
}
