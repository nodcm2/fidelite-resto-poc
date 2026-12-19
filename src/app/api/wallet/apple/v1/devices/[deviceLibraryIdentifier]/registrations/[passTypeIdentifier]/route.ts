import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ deviceLibraryIdentifier: string; passTypeIdentifier: string }> },
) {
  const { deviceLibraryIdentifier, passTypeIdentifier } = await context.params;
  const url = new URL(request.url);
  const updatedSince = url.searchParams.get("passesUpdatedSince");
  const rows = await sql<{ serial_number: string; updated_at: string | Date }>(
    `select d.serial_number, p.updated_at
     from wallet_devices d
     join wallet_passes p on p.serial_number = d.serial_number
     where d.device_library_id = $1 and d.pass_type_id = $2`,
    [deviceLibraryIdentifier, passTypeIdentifier],
  );
  const serialNumbers = rows
    .filter((row) => !updatedSince || new Date(row.updated_at).getTime() > new Date(updatedSince).getTime())
    .map((row) => row.serial_number);
  if (serialNumbers.length === 0) {
    return new Response(null, { status: 204 });
  }
  const lastUpdated = rows
    .map((row) => new Date(row.updated_at).toISOString())
    .sort()
    .at(-1);
  return Response.json({ serialNumbers, lastUpdated });
}
