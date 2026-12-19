import { dispatchLinks, getOffer, markDelivery } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { getCustomerById } from "@/lib/loyalty";
import { z } from "zod";

export const dynamic = "force-dynamic";

const schema = z.object({
  customerId: z.string().min(1),
  channel: z.enum(["whatsapp", "sms"]),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const offer = await getOffer(id);
  if (!offer) return jsonError("Offre introuvable.", 404);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonError("Données d'envoi invalides.", 400);
  const customer = await getCustomerById(parsed.data.customerId);
  if (!customer) return jsonError("Client introuvable.", 404);
  const { message } = dispatchLinks(customer, offer);
  await markDelivery({
    offerId: offer.id,
    customerId: customer.id,
    channel: parsed.data.channel,
    message,
  });
  return Response.json({ ok: true });
}
