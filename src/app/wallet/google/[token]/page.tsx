import { WalletPreview } from "../../WalletPreview";

export default async function GoogleWalletPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <WalletPreview token={token} platform="google" />;
}
