import { createOffer, listOffers } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { firstZodError, offerSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ offers: await listOffers() });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = offerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstZodError(parsed.error), 400);
  }
  if (parsed.data.audienceType === "min_stamps" && parsed.data.audienceMinStamps == null) {
    return jsonError("Indiquez le nombre minimum de tampons.", 400);
  }
  if (parsed.data.audienceType === "manual" && !(parsed.data.selectedCustomerIds?.length)) {
    return jsonError("Sélectionnez au moins un client.", 400);
  }
  const offer = await createOffer(parsed.data);
  return Response.json({ offer });
}
