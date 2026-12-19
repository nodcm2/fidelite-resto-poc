"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AppNav } from "@/components/AppNav";

type PreviewPayload = {
  mode?: string;
  message?: string;
  pass?: {
    organizationName?: string;
    storeCard?: {
      headerFields?: { label: string; value: string }[];
      secondaryFields?: { label: string; value: string }[];
      auxiliaryFields?: { label: string; value: string }[];
      backFields?: { label: string; value: string; attributedValue?: string }[];
    };
  };
  loyaltyObject?: {
    accountName?: string;
    loyaltyPoints?: { balance?: { string?: string } };
    linksModuleData?: { uris?: { uri: string; description: string }[] };
    textModulesData?: { header: string; body: string }[];
  };
  restaurantName?: string;
  error?: string;
};

export function WalletPreview({ token, platform }: { token: string; platform: "apple" | "google" }) {
  const [data, setData] = useState<PreviewPayload | null>(null);
  const [showBack, setShowBack] = useState(false);
  const [qr, setQr] = useState("");

  useEffect(() => {
    fetch(`/api/wallet/${platform}/${encodeURIComponent(token)}?format=json`)
      .then(async (response) => {
        const payload = (await response.json()) as PreviewPayload;
        if (!response.ok) throw new Error(payload.error ?? "Pass introuvable.");
        setData(payload);
      })
      .catch((error: Error) => setData({ error: error.message }));
  }, [platform, token]);

  useEffect(() => {
    const url = `${window.location.origin}/card/${token}`;
    QRCode.toDataURL(url, { margin: 1, width: 180, color: { dark: "#1c1410", light: "#fffaf3" } })
      .then(setQr)
      .catch(() => undefined);
  }, [token]);

  const reviewHref =
    platform === "apple"
      ? data?.pass?.storeCard?.backFields?.[0]?.attributedValue?.match(/href="([^"]+)"/)?.[1]
      : data?.loyaltyObject?.linksModuleData?.uris?.[0]?.uri;

  return (
    <div className="min-h-screen">
      <AppNav current="card" />
      <main className="mx-auto max-w-md px-4 py-8 pb-24 md:pb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">
          {platform === "apple" ? "Apple Wallet" : "Google Wallet"} · aperçu POC
        </p>
        <h1 className="mt-2 font-serif text-3xl">
          {platform === "apple" ? "Carte Apple Wallet" : "Carte Google Wallet"}
        </h1>
        {data?.message ? <p className="mt-3 text-sm text-[#6f6258]">{data.message}</p> : null}
        {data?.error ? <p className="mt-3 text-sm text-[#7a2e2a]">{data.error}</p> : null}

        <article className="mt-5 rounded-[32px] bg-[#1c1410] p-6 text-[#fffaf3] shadow-xl">
          <p className="text-xs uppercase tracking-[0.18em] text-[#e8d7b0]">
            {data?.pass?.organizationName ?? data?.restaurantName ?? "Restaurant"}
          </p>
          {!showBack ? (
            <>
              <p className="mt-4 text-sm text-[#e8dccb]">Tampons</p>
              <p className="font-serif text-4xl">
                {data?.pass?.storeCard?.headerFields?.[0]?.value ??
                  data?.loyaltyObject?.loyaltyPoints?.balance?.string ??
                  "—"}
              </p>
              <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                {(data?.pass?.storeCard?.secondaryFields ?? []).map((field) => (
                  <div key={field.label}>
                    <p className="text-[#e8d7b0]">{field.label}</p>
                    <p>{field.value}</p>
                  </div>
                ))}
                {platform === "google" ? (
                  <>
                    <div>
                      <p className="text-[#e8d7b0]">Membre</p>
                      <p>{data?.loyaltyObject?.accountName}</p>
                    </div>
                    <div>
                      <p className="text-[#e8d7b0]">Récompense</p>
                      <p>{data?.loyaltyObject?.textModulesData?.[0]?.body}</p>
                    </div>
                  </>
                ) : null}
              </div>
              <p className="mt-4 text-sm text-[#e8dccb]">
                Offre :{" "}
                {data?.pass?.storeCard?.auxiliaryFields?.[0]?.value ??
                  data?.loyaltyObject?.textModulesData?.[1]?.body ??
                  "Aucune offre récente"}
              </p>
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR code de la carte Wallet" className="mt-5 h-28 w-28 rounded-2xl bg-[#fffaf3] p-1" />
              ) : null}
            </>
          ) : (
            <div className="mt-5">
              <p className="text-sm text-[#e8d7b0]">Verso</p>
              {reviewHref ? (
                <a
                  href={reviewHref}
                  className="review-link mt-3 inline-flex text-base"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Laisser un avis sur Google
                </a>
              ) : null}
            </div>
          )}
        </article>

        <button
          className="mt-4 w-full rounded-full bg-[#fffaf3] px-4 py-3"
          onClick={() => setShowBack((value) => !value)}
        >
          {showBack ? "Voir le recto" : "Voir le verso"}
        </button>
        <a href={`/card/${token}`} className="mt-3 block text-center text-sm underline">
          Retour à la carte web
        </a>
      </main>
    </div>
  );
}
