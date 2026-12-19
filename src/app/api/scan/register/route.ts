import { cardCookieHeader } from "@/lib/cookies";
import { jsonError } from "@/lib/http";
import {
  getCustomerByPhone,
  publicCustomer,
  registerCustomer,
  requireQrToken,
} from "@/lib/loyalty";
import { normalizePhone } from "@/lib/phone";
import { enforcePublicRateLimit } from "@/lib/rate-limit";
import { ensureWalletPass } from "@/lib/wallet";
import { firstZodError, registerSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, "scan-register");
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstZodError(parsed.error), 400);
  }

  try {
    await requireQrToken(parsed.data.qrToken);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "QR code invalide.", 403);
  }

  const phone = normalizePhone(parsed.data.phone);
  if (!phone) {
    return jsonError("Indiquez un numéro de téléphone valide.", 400);
  }

  const existing = await getCustomerByPhone(phone);
  const customer =
    existing ??
    (await registerCustomer({
      firstName: parsed.data.firstName,
      lastName: parsed.data.lastName,
      dateOfBirth: parsed.data.dateOfBirth,
      phone,
    }));

  await ensureWalletPass(customer);
  const response = Response.json({
    customer: publicCustomer(customer),
    stamped: false,
    rewardUnlocked: false,
    pendingEleventhVisit: customer.pendingEleventhVisit,
    duplicate: false,
    cooldownActive: false,
    cooldownMessage: null,
    showGoogleReview: !customer.hasLeftGoogleReview,
    returning: Boolean(existing),
    onboardingOnly: true,
  });
  response.headers.append("Set-Cookie", cardCookieHeader(customer.cardToken));
  return response;
}
