import { jsonError, requestOrigin } from "@/lib/http";
import { getCustomerById } from "@/lib/loyalty";
import { buildApplePassPayload, buildSignedApplePass, getWalletPassBySerial } from "@/lib/wallet";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ passTypeIdentifier: string; serialNumber: string }> },
) {
  const { serialNumber } = await context.params;
  const header = request.headers.get("authorization") ?? "";
  const token = header.replace(/^ApplePass\s+/i, "").trim();
  const pass = await getWalletPassBySerial(serialNumber);
  if (!pass || pass.authentication_token !== token) {
    return jsonError("Pass non autorisé.", 401);
  }
  const customer = await getCustomerById(pass.customer_id);
  if (!customer) return jsonError("Carte introuvable.", 404);
  const origin = requestOrigin(request);
  const signed = await buildSignedApplePass(customer, origin);
  if (!signed) {
    return Response.json(await buildApplePassPayload(customer, origin));
  }
  return new Response(new Uint8Array(signed), {
    headers: {
      "Content-Type": "application/vnd.apple.pkpass",
    },
  });
}
