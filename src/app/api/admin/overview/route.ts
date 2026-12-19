import { getAdminStats, serializeAdminCustomer } from "@/lib/admin";
import { getSettings, listCustomers } from "@/lib/loyalty";
import { isR2Configured } from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function GET() {
  const [stats, settings, customers] = await Promise.all([
    getAdminStats(),
    getSettings(),
    listCustomers(),
  ]);
  return Response.json({
    stats,
    settings,
    customers: customers.map(serializeAdminCustomer),
    r2Configured: isR2Configured(),
  });
}
