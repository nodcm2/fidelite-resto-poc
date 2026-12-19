import { updateSettings } from "@/lib/admin";
import { jsonError } from "@/lib/http";
import { getSettings } from "@/lib/loyalty";
import { firstZodError, settingsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getSettings());
}

export async function PUT(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Requête invalide.", 400);
  }
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(firstZodError(parsed.error), 400);
  }
  await updateSettings(parsed.data);
  return Response.json(await getSettings());
}
