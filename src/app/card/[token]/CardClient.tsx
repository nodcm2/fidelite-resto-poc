"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { AppNav } from "@/components/AppNav";

type CardPayload = {
  restaurantName: string;
  googleReviewUrl?: string;
  logoUrl?: string | null;
  customer: {
    firstName: string;
    lastName: string;
    stamps: number;
    rewardsAvailable: number;
    cardToken: string;
    pendingEleventhVisit?: boolean;
    walletEnrolled?: boolean;
  };
  rewards: { code: string; status: string }[];
  error?: string;
};

type WalletNotification = {
  id: string;
  title: string;
  body: string;
  kind: string;
  createdAt: string;
};

export function CardClient({ token }: { token: string }) {
  const [data, setData] = useState<CardPayload | null>(null);
  const [notifications, setNotifications] = useState<WalletNotification[]>([]);
  const [qr, setQr] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<WalletNotification | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/card/${encodeURIComponent(token)}`);
        const payload = (await response.json()) as CardPayload;
        if (!response.ok) throw new Error(payload.error ?? "Carte introuvable.");
        if (cancelled) return;
        setData(payload);
        window.localStorage.setItem("fidelite_card_token", payload.customer.cardToken);
        const notesResponse = await fetch(`/api/card/${encodeURIComponent(token)}/notifications`);
        const notesPayload = (await notesResponse.json()) as { notifications?: WalletNotification[] };
        if (cancelled) return;
        const nextNotes = notesPayload.notifications ?? [];
        setNotifications((current) => {
          if (nextNotes[0] && nextNotes[0].id !== current[0]?.id) {
            setBanner(nextNotes[0]);
          }
          return nextNotes;
        });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Carte introuvable.");
      }
    }
    load();
    const timer = window.setInterval(load, 3000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [token]);

  useEffect(() => {
    if (!data) return;
    const url = `${window.location.origin}/card/${data.customer.cardToken}`;
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#1c1410", light: "#fffaf3" } })
      .then(setQr)
      .catch(() => undefined);
  }, [data]);

  const availableRewards = useMemo(
    () => data?.rewards.filter((reward) => reward.status === "available") ?? [],
    [data],
  );

  if (error) {
    return (
      <div className="min-h-screen">
        <AppNav current="card" />
        <p className="p-8 pb-24 text-center text-[#7a2e2a] md:pb-10">{error}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen">
        <AppNav current="card" />
        <p className="p-8 pb-24 text-center md:pb-10">Chargement de votre carte…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppNav restaurantName={data.restaurantName} logoUrl={data.logoUrl} current="card" />
      <main className="mx-auto max-w-md px-4 py-8 pb-24 md:pb-10">
        {banner ? (
          <div className="mb-4 overflow-hidden rounded-[28px] bg-[#1c1410] text-[#fffaf3] shadow-xl">
            <div className="flex items-center justify-between px-4 pt-3 text-[11px] uppercase tracking-[0.18em] text-[#e8d7b0]">
              <span>Wallet · maintenant</span>
              <button className="text-[#e8dccb]" onClick={() => setBanner(null)}>
                Fermer
              </button>
            </div>
            <div className="px-4 pb-4 pt-2">
              <p className="font-medium">{banner.title}</p>
              <p className="mt-1 text-sm text-[#e8dccb]">{banner.body}</p>
            </div>
          </div>
        ) : null}
        {data.customer.pendingEleventhVisit ? (
          <div className="mb-4 rounded-3xl bg-[#7a2e2a] px-4 py-3 text-center text-[#fffaf3]">
            <p className="font-medium">11e passage enregistré</p>
            <p className="mt-1 text-sm text-[#f0d9d6]">
              En attente de confirmation du caissier pour appliquer le repas offert 15 € et
              remettre votre carte à 0.
            </p>
          </div>
        ) : null}
        <article className="card-shine overflow-hidden rounded-[32px] p-6 text-[#fffaf3] shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#e8d7b0]">Carte fidélité</p>
              <h1 className="mt-1 font-serif text-3xl">{data.restaurantName}</h1>
            </div>
            <span className="rounded-full border border-[#c4a46a]/50 px-3 py-1 text-xs">Wallet</span>
          </div>
          <p className="mt-6 text-sm text-[#e8dccb]">Titulaire</p>
          <p className="font-serif text-2xl">
            {data.customer.firstName} {data.customer.lastName}
          </p>
          <div className="mt-6 grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, index) => {
              const filled = index < data.customer.stamps;
              return (
                <div
                  key={index}
                  className={`flex aspect-square items-center justify-center rounded-2xl border text-sm ${
                    filled
                      ? "border-[#c4a46a] bg-[#c4a46a] text-[#1c1410]"
                      : "border-white/15 bg-white/5 text-white/50"
                  }`}
                >
                  {filled ? "★" : index + 1}
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-sm text-[#e8dccb]">
            {data.customer.stamps} / 10 tampons · 10 tampons = repas offert 15 €
          </p>
          {availableRewards.length > 0 ? (
            <div className="mt-5 rounded-3xl bg-[#7a2e2a] p-4">
              <p className="text-xs uppercase tracking-[0.18em] text-[#e8d7b0]">Récompense disponible</p>
              <p className="mt-1 font-serif text-2xl">Repas offert — 15 €</p>
              {availableRewards.map((reward) => (
                <p key={reward.code} className="mt-2 font-mono text-sm tracking-wider">
                  Code {reward.code}
                </p>
              ))}
            </div>
          ) : null}
          <div className="mt-6 flex items-center gap-4">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="QR code de la carte fidélité" className="h-28 w-28 rounded-2xl bg-[#fffaf3] p-1" />
            ) : null}
            <p className="text-sm text-[#e8dccb]">
              Présentez ce QR au caissier. Lui seul peut ajouter un tampon après l&apos;inscription.
            </p>
          </div>
          {data.googleReviewUrl ? (
            <a
              href={data.googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="review-link mt-5 inline-flex text-sm"
            >
              Laisser un avis sur Google
            </a>
          ) : null}
        </article>

        <a
          href={`/api/wallet/apple/${encodeURIComponent(data.customer.cardToken)}`}
          className="mt-5 flex w-full items-center justify-center rounded-full bg-[#1c1410] px-4 py-3 text-white"
          style={{ color: "#fff" }}
        >
          Ajouter à Apple Wallet
        </a>
        <a
          href={`/api/wallet/google/${encodeURIComponent(data.customer.cardToken)}`}
          className="mt-3 flex w-full items-center justify-center rounded-full bg-[#7a2e2a] px-4 py-3 text-white"
          style={{ color: "#fff" }}
        >
          Ajouter à Google Wallet
        </a>

        <section className="mt-6 rounded-[28px] border border-[#e4d5c0] bg-[#fffaf3] p-5">
          <h2 className="font-serif text-2xl">Notifications Wallet</h2>
          <p className="mt-1 text-sm text-[#6f6258]">
            Les offres et l&apos;anniversaire arrivent ici, comme sur l&apos;écran verrouillé.
          </p>
          <div className="mt-4 space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-[#6f6258]">Aucune notification pour le moment.</p>
            ) : (
              notifications.map((notification) => (
                <article key={notification.id} className="rounded-2xl bg-[#1c1410] px-4 py-3 text-[#fffaf3]">
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#e8d7b0]">
                    {data.restaurantName} · Wallet
                  </p>
                  <p className="mt-1 font-medium">{notification.title}</p>
                  <p className="mt-1 text-sm text-[#e8dccb]">{notification.body}</p>
                </article>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
