import Link from "next/link";

export function AppNav({
  restaurantName,
  logoUrl,
  current,
}: {
  restaurantName?: string;
  logoUrl?: string | null;
  current?: "home" | "scan" | "admin" | "card" | "scanner";
}) {
  const links = [
    { href: "/scan", id: "scan", label: "Client" },
    { href: "/admin/scanner", id: "scanner", label: "Scanner Caisse" },
    { href: "/admin", id: "admin", label: "Admin" },
  ] as const;

  return (
    <header className="sticky top-0 z-30 border-b border-[#e4d5c0] bg-[#fffaf3]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-center gap-3">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
          ) : null}
          <span className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#7a2e2a]">Fidélité Restaurant — POC</p>
            <p className="truncate font-serif text-lg text-[#1c1410]">
              {restaurantName ?? "Le Comptoir des Halles"}
            </p>
          </span>
        </Link>
        <nav className="hidden shrink-0 flex-wrap gap-2 text-sm md:flex">
          {links.map((link) => {
            const active = current === link.id;
            return (
              <Link
                key={link.id}
                href={link.href}
                className={`rounded-full px-3 py-1.5 ${active ? "bg-[#7a2e2a] text-white" : "bg-[#f0e4d2] text-[#1c1410]"}`}
                style={active ? { color: "#fff" } : undefined}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
