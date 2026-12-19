import { serializeAdminCustomer } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { creditStamp } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    const result = await creditStamp(id);
    return Response.json({
      customer: serializeAdminCustomer(result.customer),
      rewardUnlocked: result.rewardUnlocked,
    });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Impossible de créditer le tampon.", status);
  }
}
