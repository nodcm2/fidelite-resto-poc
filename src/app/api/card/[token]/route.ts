import { jsonError } from "@/lib/http";
import { getCustomerByCardToken, getSettings, listRewards, publicCustomer } from "@/lib/loyalty";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const limited = enforcePublicRateLimit(request, "card");
  if (limited) return limited;

  const { token } = await context.params;
  const customer = await getCustomerByCardToken(token);
  if (!customer) {
    return jsonError("Carte fidélité introuvable.", 404);
  }
  const settings = await getSettings();
  const rewards = await listRewards(customer.id);
  return Response.json({
    restaurantName: settings.restaurantName,
    googleReviewUrl: settings.googleReviewUrl,
    logoUrl: settings.logoUrl,
    customer: publicCustomer(customer),
    rewards: rewards.map((reward) => ({
      code: reward.code,
      status: reward.status,
      createdAt: reward.createdAt,
    })),
  });
}
