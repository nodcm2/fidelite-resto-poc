import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({
    r2Configured: isR2Configured(),
  });
}
