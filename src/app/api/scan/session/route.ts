import { readCardCookie } from "@/lib/cookies";
import { jsonError } from "@/lib/http";
import { getCustomerByCardToken, getSettings } from "@/lib/loyalty";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limited = enforcePublicRateLimit(request, "scan-session");
  if (limited) return limited;

  const url = new URL(request.url);
  const qrToken = url.searchParams.get("token")?.trim() ?? "";
  const settings = await getSettings();
  if (!qrToken || qrToken !== settings.qrToken) {
    return jsonError("Ce QR code n'est plus valide. Demandez le QR code actuel au restaurant.", 403);
  }

  const cardToken = readCardCookie(request) ?? url.searchParams.get("cardToken");
  const customer = cardToken ? await getCustomerByCardToken(cardToken) : null;

  return Response.json({
    restaurantName: settings.restaurantName,
    googleReviewUrl: settings.googleReviewUrl,
    logoUrl: settings.logoUrl,
    demoMode: settings.demoMode,
    recognized: Boolean(customer),
    firstName: customer?.firstName ?? null,
    cardToken: customer?.cardToken ?? null,
  });
}
