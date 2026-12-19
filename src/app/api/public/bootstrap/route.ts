import { getSettings } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSettings();
  return Response.json({
    restaurantName: settings.restaurantName,
    googleReviewUrl: settings.googleReviewUrl,
    demoMode: settings.demoMode,
    cooldownHours: settings.cooldownHours,
    qrToken: settings.qrToken,
    logoUrl: settings.logoUrl,
  });
}
