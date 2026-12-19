import { jsonError } from "@/lib/http";
import { registerWalletDevice, unregisterWalletDevice } from "@/lib/wallet";

export const dynamic = "force-dynamic";

function applePassToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.replace(/^ApplePass\s+/i, "").trim();
}

export async function POST(
  request: Request,
  context: {
    params: Promise<{
      deviceLibraryIdentifier: string;
      passTypeIdentifier: string;
      serialNumber: string;
    }>;
  },
) {
  const params = await context.params;
  let body: { pushToken?: string } = {};
  try {
    body = (await request.json()) as { pushToken?: string };
  } catch {
    return jsonError("Jeton push manquant.", 400);
  }
  if (!body.pushToken) return jsonError("Jeton push manquant.", 400);
  try {
    await registerWalletDevice({
      deviceLibraryId: params.deviceLibraryIdentifier,
      passTypeId: params.passTypeIdentifier,
      serialNumber: params.serialNumber,
      pushToken: body.pushToken,
      authenticationToken: applePassToken(request),
    });
    return new Response(null, { status: 201 });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Enregistrement impossible.", status);
  }
}

export async function DELETE(
  request: Request,
  context: {
    params: Promise<{
      deviceLibraryIdentifier: string;
      passTypeIdentifier: string;
      serialNumber: string;
    }>;
  },
) {
  const params = await context.params;
  try {
    await unregisterWalletDevice({
      deviceLibraryId: params.deviceLibraryIdentifier,
      passTypeId: params.passTypeIdentifier,
      serialNumber: params.serialNumber,
      authenticationToken: applePassToken(request),
    });
    return new Response(null, { status: 200 });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 400;
    return jsonError(error instanceof Error ? error.message : "Désinscription impossible.", status);
  }
}
