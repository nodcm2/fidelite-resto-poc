import { serializeAdminCustomer } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { redeemReward } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    const customer = await redeemReward(id);
    return Response.json({ customer: serializeAdminCustomer(customer) });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Impossible de valider la récompense.", status);
  }
}
