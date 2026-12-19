import { WalletPreview } from "../../WalletPreview";

export default async function AppleWalletPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <WalletPreview token={token} platform="apple" />;
}
