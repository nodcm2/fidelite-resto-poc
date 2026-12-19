import { jsonError } from "@/lib/http";
import { listCampaignHistory, sendBirthdayWalletPushes } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET() {
  const history = await listCampaignHistory();
  return Response.json({
    history: history.map((row) => ({
      id: row.id,
      mode: row.mode,
      audienceType: row.audience_type,
      recipientCount: row.recipient_count,
      createdAt: new Date(row.created_at).toISOString(),
      title: row.title,
    })),
  });
}

export async function POST() {
  try {
    const result = await sendBirthdayWalletPushes();
    return Response.json(result);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Envoi anniversaire impossible.", 400);
  }
}
