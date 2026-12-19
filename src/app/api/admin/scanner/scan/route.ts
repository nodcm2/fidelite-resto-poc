import { serializeAdminCustomer } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { applyVisitStamp, extractCardToken, getCustomerByCardToken } from "@/lib/loyalty";
import { firstZodError, cashierScanSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = cashierScanSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstZodError(parsed.error), 400);
  }
  const cardToken = extractCardToken(parsed.data.payload);
  if (!cardToken) {
    return jsonError("Ce QR code ne correspond pas à une carte fidélité.", 400);
  }
  const customer = await getCustomerByCardToken(cardToken);
  if (!customer) {
    return jsonError("Carte fidélité introuvable.", 404);
  }

  if (customer.stamps >= 10 && customer.rewardsAvailable > 0) {
    const result = await applyVisitStamp(customer, {
      skipCooldown: false,
      scanKey: parsed.data.scanKey,
    });
    return Response.json({
      customer: serializeAdminCustomer(result.customer),
      stamped: false,
      rewardUnlocked: false,
      needsEleventhConfirm: !result.cooldownActive,
      pendingEleventhVisit: result.pendingEleventhVisit,
      cooldownActive: result.cooldownActive,
      cooldownMessage: result.cooldownMessage ?? null,
      duplicate: result.duplicate,
    });
  }

  try {
    const result = await applyVisitStamp(customer, { scanKey: parsed.data.scanKey });
    return Response.json({
      customer: serializeAdminCustomer(result.customer),
      stamped: result.stamped,
      rewardUnlocked: result.rewardUnlocked,
      needsEleventhConfirm: false,
      pendingEleventhVisit: result.pendingEleventhVisit,
      cooldownActive: result.cooldownActive,
      cooldownMessage: result.cooldownMessage ?? null,
      duplicate: result.duplicate,
    });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Scan caisse impossible.", 400);
  }
}
