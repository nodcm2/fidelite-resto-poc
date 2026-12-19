"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const ITEMS = [
  { href: "/", id: "home", label: "Accueil" },
  { href: "/admin/scanner", id: "scanner", label: "Scanner" },
  { href: "/admin?tab=offers", id: "offers", label: "Offres" },
  { href: "/admin", id: "admin", label: "Admin" },
  { href: "/scan", id: "scan", label: "Client" },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");

  function isActive(id: (typeof ITEMS)[number]["id"]) {
    if (id === "home") return pathname === "/";
    if (id === "scanner") return pathname.startsWith("/admin/scanner");
    if (id === "offers") return pathname === "/admin" && (tab === "offers" || tab === "offres");
    if (id === "admin") return pathname === "/admin" && tab !== "offers" && tab !== "offres";
    if (id === "scan") return pathname.startsWith("/scan") || pathname.startsWith("/card");
    return false;
  }

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e4d5c0] bg-[#fffaf3]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Navigation mobile"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {ITEMS.map((item) => {
          const active = isActive(item.id);
          return (
            <li key={item.id}>
              <Link
                href={item.href}
                className={`flex min-h-14 flex-col items-center justify-center px-1 text-[11px] ${
                  active ? "font-medium text-[#7a2e2a]" : "text-[#6f6258]"
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
