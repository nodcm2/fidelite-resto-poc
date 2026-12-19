import { rotateQrToken } from "@/lib/admin";
import { getSettings } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function POST() {
  const qrToken = await rotateQrToken();
  const settings = await getSettings();
  return Response.json({ qrToken, settings });
}
