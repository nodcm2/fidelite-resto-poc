import { jsonError } from "@/lib/http";
import { getCustomerByCardToken } from "@/lib/loyalty";
import { listCustomerNotifications } from "@/lib/notifications";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ token: string }> },
) {
  const limited = enforcePublicRateLimit(request, "card-notifications");
  if (limited) return limited;
  const { token } = await context.params;
  const customer = await getCustomerByCardToken(token);
  if (!customer) return jsonError("Carte fidélité introuvable.", 404);
  const notifications = await listCustomerNotifications(customer.id);
  return Response.json({ notifications });
}
