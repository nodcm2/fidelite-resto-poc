import { jsonError } from "@/lib/http";
import { markGoogleReview, publicCustomer } from "@/lib/loyalty";
import { enforcePublicRateLimit } from "@/lib/rate-limit";
import { firstZodError, reviewSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, "scan-review");
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstZodError(parsed.error), 400);
  }

  try {
    const customer = await markGoogleReview(parsed.data.cardToken);
    return Response.json({ customer: publicCustomer(customer) });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Impossible d'enregistrer l'avis.", status);
  }
}
