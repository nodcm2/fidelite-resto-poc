"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppNav } from "@/components/AppNav";
import { isAtLeast18, UNDERAGE_MESSAGE } from "@/lib/age";

type Session = {
  restaurantName: string;
  googleReviewUrl: string;
  logoUrl?: string | null;
  demoMode: boolean;
  recognized: boolean;
  firstName: string | null;
  cardToken: string | null;
};

type ScanResponse = {
  error?: string;
  customer?: { cardToken: string; firstName: string; stamps: number };
  showGoogleReview?: boolean;
  returning?: boolean;
};

const STORAGE_KEY = "fidelite_card_token";

export function ScanClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qrToken = searchParams.get("token") ?? "";
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [pendingCard, setPendingCard] = useState<string | null>(null);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    phone: "",
  });
  const submitInFlight = useRef(false);

  const storedToken = useMemo(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(STORAGE_KEY);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      let activeToken = qrToken;
      if (!activeToken) {
        const bootstrap = await fetch("/api/public/bootstrap").then((response) => response.json());
        activeToken = bootstrap.qrToken ?? "";
        if (activeToken) {
          router.replace(`/scan?token=${encodeURIComponent(activeToken)}`);
        }
      }
      const tokenQuery = activeToken ? `token=${encodeURIComponent(activeToken)}` : "";
      const cardQuery = storedToken ? `&cardToken=${encodeURIComponent(storedToken)}` : "";
      const response = await fetch(`/api/scan/session?${tokenQuery}${cardQuery}`);
      const payload = (await response.json()) as Session & { error?: string };
      if (cancelled) return;
      if (!response.ok) {
        setError(payload.error ?? "Impossible de lire le QR code.");
        return;
      }
      setSession(payload);
    }
    boot().catch(() => setError("Le scan n'a pas pu démarrer."));
    return () => {
      cancelled = true;
    };
  }, [qrToken, storedToken, router]);

  function goToCard(cardToken: string) {
    router.replace(`/card/${cardToken}`);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!isAtLeast18(form.dateOfBirth)) {
      setError(UNDERAGE_MESSAGE);
      return;
    }
    if (submitInFlight.current) return;
    submitInFlight.current = true;
    setBusy(true);
    const response = await fetch("/api/scan/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, qrToken }),
    });
    const payload = (await response.json()) as ScanResponse;
    setBusy(false);
    submitInFlight.current = false;
    if (!response.ok) {
      setError(payload.error ?? "Inscription impossible.");
      return;
    }
    if (!payload.customer) return;
    window.localStorage.setItem(STORAGE_KEY, payload.customer.cardToken);
    setPendingCard(payload.customer.cardToken);
    if (payload.showGoogleReview) {
      setReviewOpen(true);
      return;
    }
    goToCard(payload.customer.cardToken);
  }

  async function leaveGoogleReview() {
    if (!pendingCard) return;
    setBusy(true);
    await fetch("/api/scan/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cardToken: pendingCard }),
    });
    setBusy(false);
    goToCard(pendingCard);
  }

  function skipGoogleReview() {
    if (!pendingCard) return;
    setReviewOpen(false);
    goToCard(pendingCard);
  }

  return (
    <div className="min-h-screen">
      <AppNav restaurantName={session?.restaurantName} logoUrl={session?.logoUrl} current="scan" />
      <main className="mx-auto max-w-lg px-4 py-8">
        <section className="rounded-[28px] border border-[#e4d5c0] bg-[#fffaf3] p-6 shadow-sm">
          <p className="text-xs uppercase tracking-[0.22em] text-[#7a2e2a]">Inscription fidélité</p>
          <h1 className="mt-2 font-serif text-3xl">Bienvenue</h1>
          <p className="mt-2 text-[#6f6258]">
            {session?.recognized
              ? `Bonjour ${session.firstName}, votre carte est déjà créée. Présentez le QR de votre Wallet au caissier pour recevoir un tampon.`
              : "Scannez ce QR une seule fois pour créer votre carte. Indiquez uniquement les 4 informations nécessaires."}
          </p>

          {error ? (
            <p className="mt-4 rounded-2xl bg-[#f8d7d3] px-3 py-2 text-sm text-[#7a2e2a]" role="alert">
              {error}
            </p>
          ) : null}

          {!session ? (
            <p className="mt-6 text-sm text-[#6f6258]">Lecture du QR code…</p>
          ) : !session.recognized ? (
            <form className="mt-6 space-y-4" onSubmit={onSubmit}>
              <Field label="Prénom" value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName })} />
              <Field label="Nom" value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName })} />
              <label className="block text-sm">
                Date de naissance
                <input
                  required
                  type="date"
                  className="mt-1 w-full rounded-2xl border border-[#e4d5c0] bg-white px-3 py-3"
                  value={form.dateOfBirth}
                  onChange={(event) => setForm({ ...form, dateOfBirth: event.target.value })}
                />
              </label>
              <Field
                label="Numéro de téléphone"
                value={form.phone}
                onChange={(phone) => setForm({ ...form, phone })}
                placeholder="06 12 34 56 78"
              />
              <p className="text-xs text-[#6f6258]">
                Conformément au RGPD, nous conservons uniquement prénom, nom, date de naissance et
                téléphone. Programme réservé aux 18 ans et plus.
              </p>
              <button
                disabled={busy || !qrToken}
                className="w-full rounded-full bg-[#7a2e2a] px-4 py-3 text-white disabled:opacity-60"
              >
                {busy ? "Création de la carte…" : "Créer ma carte Wallet"}
              </button>
            </form>
          ) : (
            <a
              href={`/card/${session.cardToken ?? storedToken ?? ""}`}
              className="mt-6 flex w-full items-center justify-center rounded-full bg-[#7a2e2a] px-4 py-3 text-white"
              style={{ color: "#fff" }}
            >
              Ouvrir ma carte Wallet
            </a>
          )}
        </section>
      </main>

      {reviewOpen && session ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-[28px] bg-[#fffaf3] p-6 shadow-2xl">
            <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">Votre avis compte</p>
            <h2 className="mt-2 font-serif text-3xl">Laissez-nous votre avis sur Google</h2>
            <p className="mt-3 text-[#6f6258]">
              Un commentaire sincère aide {session.restaurantName}. Partagez votre retour
              d&apos;expérience sur Google.
            </p>
            <a
              href={session.googleReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                event.preventDefault();
                window.open(session.googleReviewUrl, "_blank", "noopener,noreferrer");
                void leaveGoogleReview();
              }}
              className="mt-5 flex w-full items-center justify-center rounded-full bg-[#1c1410] px-4 py-3 text-white"
              style={{ color: "#fff" }}
            >
              Donner mon avis sur Google
            </a>
            <button onClick={skipGoogleReview} className="mt-3 w-full text-sm text-[#6f6258] underline">
              Peut-être plus tard
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      {label}
      <input
        required
        className="mt-1 w-full rounded-2xl border border-[#e4d5c0] bg-white px-3 py-3"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
