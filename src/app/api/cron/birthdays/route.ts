import { jsonError } from "@/lib/http";
import { sendBirthdayWalletPushes } from "@/lib/notifications";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const header = request.headers.get("authorization") ?? "";
  const url = new URL(request.url);
  return header === `Bearer ${secret}` || url.searchParams.get("secret") === secret;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return jsonError("Cron non autorisé.", 401);
  }
  const result = await sendBirthdayWalletPushes();
  return Response.json(result);
}

export async function GET(request: Request) {
  return POST(request);
}
