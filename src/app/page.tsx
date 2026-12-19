import Link from "next/link";
import { AppNav } from "@/components/AppNav";
import { getSettings } from "@/lib/loyalty";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const settings = await getSettings();
  const scanHref = `/scan?token=${encodeURIComponent(settings.qrToken)}`;

  return (
    <div className="min-h-screen">
      <AppNav restaurantName={settings.restaurantName} logoUrl={settings.logoUrl} current="home" />
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 pb-24 md:pb-10">
        <section className="overflow-hidden rounded-[32px] bg-[#1c1410] px-6 py-10 text-[#fffaf3] shadow-xl sm:px-10">
          <p className="text-xs uppercase tracking-[0.28em] text-[#e8d7b0]">Programme de fidélité</p>
          <h1 className="mt-3 max-w-2xl font-serif text-4xl leading-tight sm:text-5xl">
            Un tampon à chaque visite. Un repas offert à 15 €.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-[#e8dccb]">
            Le client s&apos;inscrit une fois avec le QR du restaurant, puis le caissier scanne la
            carte Wallet à chaque visite. Les offres partent en notification Wallet, sans SMS ni e-mail.
          </p>
          {settings.demoMode ? (
            <p className="mt-5 inline-flex rounded-full bg-[#c4a46a] px-3 py-1 text-sm font-medium text-[#1c1410]">
              Mode Démo actif — aucun délai entre les scans
            </p>
          ) : null}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <Link
            href={scanHref}
            className="rounded-[28px] border border-[#e4d5c0] bg-[#fffaf3] p-6 shadow-sm transition hover:-translate-y-0.5"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">Parcours client</p>
            <h2 className="mt-2 font-serif text-3xl">Expérience Client (Scanner le QR)</h2>
            <p className="mt-3 text-[#6f6258]">
              Inscription 18+, puis carte Wallet avec QR à présenter en caisse.
            </p>
            <span className="mt-6 inline-flex rounded-full bg-[#7a2e2a] px-4 py-2 text-sm text-white">
              Scanner le QR
            </span>
          </Link>
          <Link
            href="/admin/scanner"
            className="rounded-[28px] border border-[#7a2e2a] bg-[#7a2e2a] p-6 text-white shadow-sm transition hover:-translate-y-0.5"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-[#e8d7b0]">Caisse</p>
            <h2 className="mt-2 font-serif text-3xl text-white">Scanner Caisse (Caissier)</h2>
            <p className="mt-3 text-[#f0d9d6]">
              En caisse, le caissier scanne le QR de la carte Wallet du client. Chaque scan ajoute
              +1 tampon. À 10/10, le repas 15 € est débloqué. À la 11e visite, le caissier confirme
              la récompense et remet la carte à 0/10.
            </p>
            <span className="mt-6 inline-flex rounded-full bg-[#fffaf3] px-4 py-2 text-sm text-[#7a2e2a]">
              Ouvrir le Scanner Caisse
            </span>
          </Link>
          <Link
            href="/admin"
            className="rounded-[28px] border border-[#e4d5c0] bg-[#fffaf3] p-6 shadow-sm transition hover:-translate-y-0.5"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">Côté restaurant</p>
            <h2 className="mt-2 font-serif text-3xl">Espace Restaurateur (Admin)</h2>
            <p className="mt-3 text-[#6f6258]">
              QR d&apos;inscription, statistiques, clients, repas 15 € et notifications push Wallet.
            </p>
            <span className="mt-6 inline-flex rounded-full bg-[#1c1410] px-4 py-2 text-sm text-white">
              Ouvrir l&apos;admin
            </span>
          </Link>
        </section>

        <section className="rounded-[28px] border border-[#e4d5c0] bg-[#fffaf3] p-6">
          <h2 className="font-serif text-2xl">Données de démonstration</h2>
          <p className="mt-2 text-[#6f6258]">
            Six clients fictifs sont déjà inscrits, dont Lucas Bernard à 9/10, Inès Dubois à 10/10
            avec une récompense 15 €, et un client dont l&apos;anniversaire tombe aujourd&apos;hui.
            Données d&apos;exemple uniquement : prénom, nom, date de naissance et téléphone.
          </p>
        </section>
      </main>
    </div>
  );
}
