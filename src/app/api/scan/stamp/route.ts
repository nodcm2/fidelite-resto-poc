import { jsonError } from "@/lib/http";
import { enforcePublicRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const limited = enforcePublicRateLimit(request, "scan-stamp");
  if (limited) return limited;
  return jsonError(
    "Les tampons sont ajoutés uniquement par le caissier, en scannant le QR de votre carte Wallet.",
    403,
  );
}
