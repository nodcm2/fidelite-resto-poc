export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    console.info("Apple Wallet log", body);
  } catch {
    // Apple may send an empty body.
  }
  return new Response(null, { status: 200 });
}
