"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { AppNav } from "@/components/AppNav";

type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  age: number | null;
  phone: string;
  phoneDisplay: string;
  stamps: number;
  rewardsAvailable: number;
  rewardsRedeemed: number;
  hasLeftGoogleReview: boolean;
  cardToken: string;
  pendingEleventhVisit?: boolean;
};

type Settings = {
  restaurantName: string;
  googleReviewUrl: string;
  demoMode: boolean;
  cooldownHours: number;
  qrToken: string;
  logoUrl: string | null;
  birthdayOfferEnabled: boolean;
  birthdayMessage: string;
};

type Stats = {
  totalCustomers: number;
  stampsDistributed: number;
  rewardsPending: number;
  rewardsRedeemed: number;
  googleReviewRate: number;
  googleReviews: number;
};

type Offer = {
  id: string;
  title: string;
  description: string;
  benefitCode: string;
  expiresAt: string | null;
  messageTemplate: string;
  audienceType: string;
  audienceMinStamps: number | null;
  imageUrl: string | null;
};

type Recipient = {
  customer: Customer;
  message: string;
};

const FILTERS = [
  { id: "all", label: "Tous" },
  { id: "near", label: "Proches de 10 tampons" },
  { id: "reward", label: "Récompense 15 € prête" },
  { id: "birthday", label: "Anniversaire ce mois-ci" },
] as const;

export function AdminClient() {
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<"qr" | "stats" | "clients" | "offres" | "params">("qr");
  const [birthdayNotice, setBirthdayNotice] = useState<string | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [qrPng, setQrPng] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [r2Configured, setR2Configured] = useState(false);
  const [selectedOffer, setSelectedOffer] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [offerForm, setOfferForm] = useState({
    title: "",
    description: "",
    benefitCode: "",
    expiresAt: "",
    messageTemplate: "Bonjour {prenom}, {offre} vous attend. Vous avez {tampons} tampon(s).",
    audienceType: "all",
    audienceMinStamps: 5,
    selectedCustomerIds: [] as string[],
    imageUrl: "" as string,
  });

  async function refresh() {
    const [overview, offerPayload] = await Promise.all([
      fetch("/api/admin/overview").then((response) => response.json()),
      fetch("/api/admin/offers").then((response) => response.json()),
    ]);
    setStats(overview.stats);
    setSettings(overview.settings);
    setCustomers(overview.customers);
    setOffers(offerPayload.offers);
    setR2Configured(Boolean(overview.r2Configured));
  }

  useEffect(() => {
    refresh().catch(() => setNotice("Impossible de charger l'espace restaurateur."));
  }, []);

  useEffect(() => {
    function applyOffersTab() {
      const tabParam = searchParams.get("tab");
      if (tabParam === "offers" || tabParam === "offres" || window.location.hash === "#offers") {
        setTab("offres");
      }
    }
    applyOffersTab();
    window.addEventListener("hashchange", applyOffersTab);
    return () => window.removeEventListener("hashchange", applyOffersTab);
  }, [searchParams]);

  const scanUrl = useMemo(() => {
    if (!settings || typeof window === "undefined") return "";
    return `${window.location.origin}/scan?token=${encodeURIComponent(settings.qrToken)}`;
  }, [settings]);

  useEffect(() => {
    if (!scanUrl) return;
    QRCode.toDataURL(scanUrl, { width: 320, margin: 1 }).then(setQrPng).catch(() => undefined);
    QRCode.toString(scanUrl, { type: "svg", margin: 1 }).then(setQrSvg).catch(() => undefined);
  }, [scanUrl]);

  const pendingEleventhVisits = customers.filter((customer) => customer.pendingEleventhVisit);

  const visibleCustomers = customers.filter((customer) => {
    const haystack = `${customer.firstName} ${customer.lastName} ${customer.phone}`.toLowerCase();
    if (query && !haystack.includes(query.toLowerCase())) return false;
    if (filter === "near") return customer.stamps >= 8;
    if (filter === "reward") return customer.rewardsAvailable > 0;
    if (filter === "birthday") return Number(customer.dateOfBirth.slice(5, 7)) === new Date().getMonth() + 1;
    return true;
  });

  async function rotateQr() {
    const response = await fetch("/api/admin/qr/rotate", { method: "POST" });
    const payload = await response.json();
    setSettings(payload.settings);
    setNotice("Le QR code a été régénéré. Les anciens QR ne fonctionnent plus.");
  }

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    const response = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settings,
        logoUrl: settings.logoUrl || null,
        birthdayOfferEnabled: settings.birthdayOfferEnabled,
        birthdayMessage: settings.birthdayMessage,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error ?? "Enregistrement impossible.");
      return;
    }
    setSettings(payload);
    setNotice("Paramètres enregistrés.");
  }

  async function customerAction(id: string, action: "stamp" | "redeem" | "review", reviewValue?: boolean) {
    const path =
      action === "review"
        ? `/api/admin/customers/${id}/review`
        : `/api/admin/customers/${id}/${action}`;
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: action === "review" ? JSON.stringify({ hasLeftGoogleReview: reviewValue }) : undefined,
    });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error ?? "Action impossible.");
      return;
    }
    await refresh();
  }

  async function createOffer(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/admin/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...offerForm,
        expiresAt: offerForm.expiresAt || null,
        audienceMinStamps: offerForm.audienceType === "min_stamps" ? offerForm.audienceMinStamps : null,
        imageUrl: offerForm.imageUrl || null,
      }),
    });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error ?? "Création d'offre impossible.");
      return;
    }
    setNotice("Offre créée.");
    setOfferForm({
      title: "",
      description: "",
      benefitCode: "",
      expiresAt: "",
      messageTemplate: "Bonjour {prenom}, {offre} vous attend. Vous avez {tampons} tampon(s).",
      audienceType: "all",
      audienceMinStamps: 5,
      selectedCustomerIds: [],
      imageUrl: "",
    });
    await refresh();
    await openOffer(payload.offer.id);
  }

  async function openOffer(id: string) {
    setSelectedOffer(id);
    const payload = await fetch(`/api/admin/offers/${id}/dispatch`).then((response) => response.json());
    setRecipients(payload.recipients ?? []);
  }

  async function sendWalletPush(id: string) {
    const response = await fetch(`/api/admin/offers/${id}/wallet-push`, { method: "POST" });
    const payload = await response.json();
    if (!response.ok) {
      setNotice(payload.error ?? "Envoi Wallet impossible.");
      return;
    }
    setNotice(
      `Notification Wallet envoyée à ${payload.recipientCount} client(s) ayant la carte Wallet. 0 € / message.`,
    );
  }

  async function testBirthdays() {
    const response = await fetch("/api/admin/birthdays", { method: "POST" });
    const payload = await response.json();
    if (!response.ok) {
      setBirthdayNotice(payload.error ?? "Envoi anniversaire impossible.");
      return;
    }
    if (!payload.enabled) {
      setBirthdayNotice("L'offre anniversaire automatique est désactivée.");
      return;
    }
    setBirthdayNotice(
      payload.sent > 0
        ? `Anniversaires du jour : ${payload.sent} notification(s) envoyée(s)${payload.customers?.length ? ` (${payload.customers.join(", ")})` : ""}.`
        : `Aucun nouvel envoi. ${payload.skipped} client(s) déjà notifié(s) cette année.`,
    );
  }

  function download(filename: string, content: string, type: string) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="admin-touch min-h-screen overflow-x-hidden">
      <AppNav restaurantName={settings?.restaurantName} logoUrl={settings?.logoUrl} current="admin" />
      <main className="mx-auto max-w-6xl overflow-x-hidden px-4 py-6 pb-24 md:pb-10">
        <a
          href="/admin/scanner"
          className="mb-5 flex min-h-11 w-full items-center justify-center rounded-full bg-[#7a2e2a] px-4 py-3 text-white"
          style={{ color: "#fff" }}
        >
          Ouvrir le Scanner Caisse
        </a>
        <div className="mb-5 flex flex-wrap gap-2">
          {[
            ["qr", "QR Code"],
            ["stats", "Statistiques"],
            ["clients", "Clients"],
            ["offres", "Offres"],
            ["params", "Paramètres"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setTab(id as typeof tab);
                setNotice(null);
              }}
              className={`min-h-11 rounded-full px-4 py-2 text-sm ${tab === id ? "bg-[#7a2e2a] text-white" : "bg-[#fffaf3]"}`}
            >
              {label}
            </button>
          ))}
        </div>
        {notice ? <p className="mb-4 rounded-2xl bg-[#f3e6c8] px-4 py-3 text-sm">{notice}</p> : null}
        {settings?.demoMode ? (
          <p className="mb-4 rounded-2xl bg-[#1c1410] px-4 py-3 text-sm text-[#fffaf3]">
            Mode Démo (sans délai entre scans) activé — vous pouvez scanner plusieurs fois de suite.
          </p>
        ) : null}

        {tab === "qr" && settings ? (
          <section className="rounded-[28px] bg-[#fffaf3] p-6 shadow-sm">
            <h1 className="font-serif text-3xl">QR Code du restaurant</h1>
            <p className="mt-2 text-[#6f6258]">
              À afficher en caisse. Le client le scanne une seule fois pour créer sa carte. Les
              tampons suivants sont ajoutés par le Scanner Caisse.
            </p>
            <div className="mt-6 flex flex-col items-start gap-6 md:flex-row">
              {qrPng ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrPng} alt="QR code du restaurant" className="h-56 w-56 rounded-3xl border border-[#e4d5c0] bg-white p-3" />
              ) : null}
              <div className="space-y-3">
                <p className="break-all text-sm text-[#6f6258]">{scanUrl}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    className="rounded-full bg-[#1c1410] px-4 py-2 text-sm text-white"
                    onClick={() => {
                      if (!qrPng) return;
                      const link = document.createElement("a");
                      link.href = qrPng;
                      link.download = "qr-fidelite.png";
                      link.click();
                    }}
                  >
                    Télécharger PNG
                  </button>
                  <button
                    className="rounded-full bg-[#1c1410] px-4 py-2 text-sm text-white"
                    onClick={() => qrSvg && download("qr-fidelite.svg", qrSvg, "image/svg+xml")}
                  >
                    Télécharger SVG
                  </button>
                  <a className="rounded-full bg-[#7a2e2a] px-4 py-2 text-sm text-white" style={{ color: "#fff" }} href={scanUrl}>
                    Tester le scan
                  </a>
                  <button className="rounded-full border border-[#7a2e2a] px-4 py-2 text-sm" onClick={rotateQr}>
                    Régénérer le QR Code
                  </button>
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {tab === "stats" && stats ? (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Total clients" value={stats.totalCustomers} />
            <Stat label="Tampons distribués" value={stats.stampsDistributed} />
            <Stat label="Récompenses 15 € en attente" value={stats.rewardsPending} />
            <Stat label="Récompenses utilisées" value={stats.rewardsRedeemed} />
            <Stat label="Taux d'avis Google" value={`${stats.googleReviewRate} %`} />
          </section>
        ) : null}

        {tab === "clients" ? (
          <section className="rounded-[28px] bg-[#fffaf3] p-6 shadow-sm">
            <h1 className="font-serif text-3xl">Liste des clients</h1>
            <p className="mt-2 text-sm text-[#6f6258]">
              Champs minimisés RGPD : prénom, nom, date de naissance, téléphone.
            </p>
            {pendingEleventhVisits.length > 0 ? (
              <div className="mt-4 rounded-3xl border border-[#7a2e2a]/20 bg-[#f8d7d3] p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-[#7a2e2a]">11e passage à confirmer</p>
                <div className="mt-3 space-y-3">
                  {pendingEleventhVisits.map((customer) => (
                    <div key={customer.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <p>
                        {customer.firstName} {customer.lastName} est à 10/10. Confirmez le repas 15 €
                        pour remettre la carte à 0.
                      </p>
                      <button
                        className="rounded-full bg-[#7a2e2a] px-4 py-2 text-sm text-white"
                        onClick={() => customerAction(customer.id, "redeem")}
                      >
                        Confirmer le 11e passage (15 €) & remettre à 0
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="mt-4 flex flex-col gap-3 md:flex-row">
              <input
                className="flex-1 rounded-2xl border border-[#e4d5c0] px-3 py-2"
                placeholder="Rechercher un client"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setFilter(item.id)}
                    className={`rounded-full px-3 py-2 text-sm ${filter === item.id ? "bg-[#7a2e2a] text-white" : "bg-[#f0e4d2]"}`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#e4d5c0] text-[#6f6258]">
                    <th className="py-2 pr-3">Client</th>
                    <th className="py-2 pr-3">Naissance</th>
                    <th className="py-2 pr-3">Téléphone</th>
                    <th className="py-2 pr-3">Tampons</th>
                    <th className="py-2 pr-3">Avis Google</th>
                    <th className="py-2 pr-3">15 €</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCustomers.map((customer) => (
                    <tr key={customer.id} className="border-b border-[#f0e4d2] align-top">
                      <td className="py-3 pr-3">
                        <div>
                          {customer.firstName} {customer.lastName}
                        </div>
                        {customer.pendingEleventhVisit ? (
                          <span className="mt-1 inline-flex rounded-full bg-[#7a2e2a] px-2 py-0.5 text-xs text-white">
                            11e passage à confirmer
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3">
                        {customer.dateOfBirth} ({customer.age} ans)
                      </td>
                      <td className="py-3 pr-3">{customer.phoneDisplay}</td>
                      <td className="py-3 pr-3">{customer.stamps}/10</td>
                      <td className="py-3 pr-3">
                        <button
                          className="underline"
                          onClick={() => customerAction(customer.id, "review", !customer.hasLeftGoogleReview)}
                        >
                          {customer.hasLeftGoogleReview ? "Avis reçu" : "Pas encore"}
                        </button>
                      </td>
                      <td className="py-3 pr-3">{customer.rewardsAvailable}</td>
                      <td className="py-3">
                        <div className="flex flex-col gap-1">
                          <button className="text-left underline" onClick={() => customerAction(customer.id, "stamp")}>
                            Créditer un tampon
                          </button>
                          <button
                            className="text-left underline disabled:opacity-40"
                            disabled={customer.rewardsAvailable < 1}
                            onClick={() => customerAction(customer.id, "redeem")}
                          >
                            {customer.pendingEleventhVisit
                              ? "Confirmer le 11e passage (15 €) & remettre à 0"
                              : "Valider le repas 15 €"}
                          </button>
                          <a className="underline" href={`/card/${customer.cardToken}`}>
                            Voir la carte
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {tab === "offres" ? (
          <section id="offers" className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
            <form onSubmit={createOffer} className="rounded-[28px] bg-[#fffaf3] p-6 shadow-sm">
              <h1 className="font-serif text-3xl">Offres personnalisées</h1>
              <div className="mt-4 space-y-3">
                <input className="w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" placeholder="Titre" value={offerForm.title} onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })} required />
                <textarea className="w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" placeholder="Description" value={offerForm.description} onChange={(e) => setOfferForm({ ...offerForm, description: e.target.value })} required />
                <input className="w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" placeholder="Avantage / Code" value={offerForm.benefitCode} onChange={(e) => setOfferForm({ ...offerForm, benefitCode: e.target.value })} required />
                <label htmlFor="offer-expires-at" className="block text-sm">
                  Date d&apos;expiration
                  <input
                    id="offer-expires-at"
                    type="date"
                    className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2"
                    value={offerForm.expiresAt}
                    onChange={(e) => setOfferForm({ ...offerForm, expiresAt: e.target.value })}
                  />
                </label>
                <label htmlFor="offer-message-template" className="block text-sm">
                  Message
                  <textarea
                    id="offer-message-template"
                    className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2"
                    value={offerForm.messageTemplate}
                    onChange={(e) => setOfferForm({ ...offerForm, messageTemplate: e.target.value })}
                    required
                  />
                </label>
                <p className="text-xs text-[#6f6258]">Variables : {"{prenom}"}, {"{tampons}"}, {"{offre}"}</p>
                <select className="w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" value={offerForm.audienceType} onChange={(e) => setOfferForm({ ...offerForm, audienceType: e.target.value })}>
                  <option value="all">Tous les clients Wallet</option>
                  <option value="near">Proches des 10 tampons</option>
                  <option value="inactive">Inactifs</option>
                  <option value="reward">Récompense prête</option>
                  <option value="min_stamps">Clients avec au moins X tampons</option>
                  <option value="birthdays">Anniversaires du mois</option>
                  <option value="manual">Sélection manuelle</option>
                </select>
                {offerForm.audienceType === "min_stamps" ? (
                  <input type="number" min={0} max={10} className="w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" value={offerForm.audienceMinStamps} onChange={(e) => setOfferForm({ ...offerForm, audienceMinStamps: Number(e.target.value) })} />
                ) : null}
                {r2Configured ? (
                  <label className="block text-sm">
                    Image de l&apos;offre (optionnel)
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="mt-1 w-full text-sm"
                      onChange={async (event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        const body = new FormData();
                        body.set("file", file);
                        body.set("folder", "offers");
                        const response = await fetch("/api/admin/upload", { method: "POST", body });
                        const payload = await response.json();
                        if (!response.ok) {
                          setNotice(payload.error ?? "Téléversement impossible.");
                          return;
                        }
                        setOfferForm({ ...offerForm, imageUrl: payload.url });
                      }}
                    />
                  </label>
                ) : (
                  <p className="text-xs text-[#6f6258]">
                    Cloudflare R2 n&apos;est pas configuré : les offres fonctionnent sans image.
                  </p>
                )}
                {offerForm.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={offerForm.imageUrl} alt="" className="h-24 rounded-2xl object-cover" />
                ) : null}
                {offerForm.audienceType === "manual" ? (
                  <div className="max-h-40 space-y-1 overflow-auto rounded-2xl border border-[#e4d5c0] p-3 text-sm">
                    {customers.map((customer) => (
                      <label key={customer.id} className="flex gap-2">
                        <input
                          type="checkbox"
                          checked={offerForm.selectedCustomerIds.includes(customer.id)}
                          onChange={(event) => {
                            const selected = event.target.checked
                              ? [...offerForm.selectedCustomerIds, customer.id]
                              : offerForm.selectedCustomerIds.filter((id) => id !== customer.id);
                            setOfferForm({ ...offerForm, selectedCustomerIds: selected });
                          }}
                        />
                        {customer.firstName} {customer.lastName}
                      </label>
                    ))}
                  </div>
                ) : null}
                <button className="w-full rounded-full bg-[#7a2e2a] px-4 py-3 text-white">Créer l&apos;offre</button>
              </div>
            </form>
            <div className="rounded-[28px] bg-[#fffaf3] p-6 shadow-sm">
              <h2 className="font-serif text-2xl">Notifications Push Wallet</h2>
              <p className="mt-2 text-sm text-[#6f6258]">
                0 € / message, uniquement pour les clients ayant la carte Wallet.
              </p>
              <button
                className="mt-3 rounded-full bg-[#7a2e2a] px-4 py-2 text-sm text-white"
                onClick={() => void testBirthdays()}
              >
                Tester l&apos;envoi anniversaires du jour
              </button>
              {birthdayNotice ? <p className="mt-2 text-sm text-[#6f6258]">{birthdayNotice}</p> : null}
              <div className="mt-4 space-y-2">
                {offers.map((offer) => (
                  <button
                    key={offer.id}
                    onClick={() => openOffer(offer.id)}
                    className={`block w-full rounded-2xl px-4 py-3 text-left ${selectedOffer === offer.id ? "bg-[#7a2e2a] text-white" : "bg-[#f0e4d2]"}`}
                  >
                    {offer.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={offer.imageUrl} alt="" className="mb-2 h-16 w-full rounded-xl object-cover" />
                    ) : null}
                    <strong>{offer.title}</strong>
                    <span className="block text-sm opacity-80">{offer.benefitCode}</span>
                  </button>
                ))}
              </div>
              {selectedOffer ? (
                <div className="mt-4">
                  <button className="rounded-full bg-[#1c1410] px-4 py-2 text-sm text-white" onClick={() => sendWalletPush(selectedOffer)}>
                    Envoyer la notification Wallet
                  </button>
                  <div className="mt-4 space-y-3">
                    {recipients.map((recipient) => (
                      <div key={recipient.customer.id} className="rounded-2xl border border-[#e4d5c0] p-3 text-sm">
                        <p className="font-medium">
                          {recipient.customer.firstName} {recipient.customer.lastName}
                        </p>
                        <p className="mt-1 text-[#6f6258]">{recipient.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {tab === "params" && settings ? (
          <form onSubmit={saveSettings} className="max-w-xl space-y-4 rounded-[28px] bg-[#fffaf3] p-6 shadow-sm">
            <h1 className="font-serif text-3xl">Paramètres du restaurant</h1>
            <label className="block text-sm">
              Nom du restaurant
              <input className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" value={settings.restaurantName} onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })} />
            </label>
            {settings.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logoUrl} alt="Logo du restaurant" className="h-16 w-16 rounded-full object-cover" />
            ) : null}
            {r2Configured ? (
              <label className="block text-sm">
                Logo du restaurant
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="mt-1 w-full text-sm"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    const body = new FormData();
                    body.set("file", file);
                    body.set("folder", "logos");
                    const response = await fetch("/api/admin/upload", { method: "POST", body });
                    const payload = await response.json();
                    if (!response.ok) {
                      setNotice(payload.error ?? "Téléversement impossible.");
                      return;
                    }
                    setSettings({ ...settings, logoUrl: payload.url });
                  }}
                />
              </label>
            ) : (
              <p className="text-sm text-[#6f6258]">
                Cloudflare R2 n&apos;est pas configuré. Le restaurant peut fonctionner sans logo.
              </p>
            )}
            <label className="block text-sm">
              URL d&apos;avis Google Maps
              <input className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" value={settings.googleReviewUrl} onChange={(e) => setSettings({ ...settings, googleReviewUrl: e.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={settings.demoMode} onChange={(e) => setSettings({ ...settings, demoMode: e.target.checked })} />
              Mode Démo (sans délai entre scans)
            </label>
            <label className="block text-sm">
              Délai anti-fraude (heures)
              <input type="number" min={1} max={72} className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2" value={settings.cooldownHours} onChange={(e) => setSettings({ ...settings, cooldownHours: Number(e.target.value) })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.birthdayOfferEnabled}
                onChange={(e) => setSettings({ ...settings, birthdayOfferEnabled: e.target.checked })}
              />
              Offre anniversaire automatique
            </label>
            <label htmlFor="birthday-message" className="block text-sm">
              Message d&apos;anniversaire
              <textarea
                id="birthday-message"
                className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2"
                value={settings.birthdayMessage}
                onChange={(e) => setSettings({ ...settings, birthdayMessage: e.target.value })}
              />
            </label>
            <p className="text-sm text-[#6f6258]">Jeton QR actif : {settings.qrToken}</p>
            <button className="rounded-full bg-[#7a2e2a] px-4 py-2 text-white">Enregistrer</button>
          </form>
        ) : null}
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-[24px] bg-[#fffaf3] p-5 shadow-sm">
      <p className="text-sm text-[#6f6258]">{label}</p>
      <p className="mt-2 font-serif text-3xl">{value}</p>
    </div>
  );
}
