import { getOffer, simulateCampaign } from "@/lib/admin";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const offer = await getOffer(id);
  if (!offer) return jsonError("Offre introuvable.", 404);
  const result = await simulateCampaign(offer);
  return Response.json(result);
}
