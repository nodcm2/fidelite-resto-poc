import { jsonError } from "@/lib/http";
import { sendOfferWalletPushById } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    const result = await sendOfferWalletPushById(id);
    return Response.json(result);
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Envoi Wallet impossible.", status);
  }
}
