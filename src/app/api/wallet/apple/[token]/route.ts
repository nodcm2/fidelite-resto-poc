import { jsonError, requestOrigin } from "@/lib/http";
import { getCustomerByCardToken } from "@/lib/loyalty";
import {
  appleWalletConfigured,
  buildApplePassPayload,
  buildSignedApplePass,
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

  await markWalletEnrolled(token, "apple");
  const origin = requestOrigin(request);
  const url = new URL(request.url);

  if (url.searchParams.get("format") === "json" || !appleWalletConfigured()) {
    if (url.searchParams.get("format") === "json") {
      return Response.json({
        mode: appleWalletConfigured() ? "signed" : "poc",
        configured: appleWalletConfigured(),
        previewUrl: `${origin}/wallet/apple/${encodeURIComponent(token)}`,
        pass: await buildApplePassPayload(customer, origin),
        message: appleWalletConfigured()
          ? "Certificats Apple détectés."
          : "Mode POC : aucun certificat Apple Pass Type ID n'est configuré. Aperçu interactif disponible.",
      });
    }
    return Response.redirect(`${origin}/wallet/apple/${encodeURIComponent(token)}`, 302);
  }

  const signed = await buildSignedApplePass(customer, origin);
  if (!signed) {
    return Response.redirect(`${origin}/wallet/apple/${encodeURIComponent(token)}`, 302);
  }
  return new Response(new Uint8Array(signed), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
      "Content-Disposition": `attachment; filename="fidelite-${token}.pkpass"`,
    },
  });
}
