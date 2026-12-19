import { jsonError, requestOrigin } from "@/lib/http";
import { getCustomerByCardToken, getSettings } from "@/lib/loyalty";
import {
  buildGoogleLoyaltyObject,
  buildGoogleSaveUrl,
  googleWalletConfigured,
  markWalletEnrolled,
} from "@/lib/wallet";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const customer = await getCustomerByCardToken(token);
  if (!customer) return jsonError("Carte fidélité introuvable.", 404);
  await markWalletEnrolled(token, "google");
  const origin = requestOrigin(request);
  const settings = await getSettings();
  const saveUrl = await buildGoogleSaveUrl(customer, origin);
  const url = new URL(request.url);

  if (url.searchParams.get("format") === "json" || !saveUrl) {
    if (url.searchParams.get("format") === "json" || !googleWalletConfigured()) {
      if (url.searchParams.get("format") === "json") {
        return Response.json({
          mode: saveUrl ? "signed" : "poc",
          configured: googleWalletConfigured(),
          saveUrl,
          previewUrl: `${origin}/wallet/google/${encodeURIComponent(token)}`,
          restaurantName: settings.restaurantName,
          customer: {
            firstName: customer.firstName,
            lastName: customer.lastName,
            stamps: customer.stamps,
            cardToken: customer.cardToken,
          },
          loyaltyObject: await buildGoogleLoyaltyObject(customer, origin),
          message: saveUrl
            ? "Lien Google Wallet signé."
            : "Mode POC : Issuer Google Wallet non configuré. Aperçu interactif disponible.",
        });
      }
      return Response.redirect(`${origin}/wallet/google/${encodeURIComponent(token)}`, 302);
    }
  }

  return Response.redirect(saveUrl!, 302);
}
