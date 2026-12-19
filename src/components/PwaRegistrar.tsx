"use client";

import { useEffect, useState } from "react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "fidelite_pwa_install_dismissed";

function isIosDevice() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export function PwaRegistrar() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosTip, setIosTip] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    if (isStandalone() || window.localStorage.getItem(DISMISS_KEY) === "1") {
      return;
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);

    if (isIosDevice()) {
      setIosTip(true);
      setVisible(true);
    }

    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  function dismiss() {
    window.localStorage.setItem(DISMISS_KEY, "1");
    setVisible(false);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    await installEvent.userChoice.catch(() => undefined);
    setInstallEvent(null);
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className="fixed inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-40 md:bottom-4 md:left-auto md:right-4 md:w-96">
      <div className="rounded-[24px] border border-[#e4d5c0] bg-[#fffaf3] p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-[#7a2e2a]">Installer l&apos;application</p>
            <p className="mt-1 font-medium">Fidélité Resto sur l&apos;écran d&apos;accueil</p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="min-h-11 min-w-11 rounded-full bg-[#f0e4d2] px-3 text-sm"
            aria-label="Fermer la bannière d'installation"
          >
            Fermer
          </button>
        </div>
        {iosTip ? (
          <p className="mt-3 text-sm text-[#6f6258]">
            Sur iPhone : touchez <strong>Partager</strong>, puis <strong>Sur l&apos;écran d&apos;accueil</strong>.
          </p>
        ) : (
          <button
            type="button"
            onClick={() => void install()}
            className="mt-3 min-h-11 w-full rounded-full bg-[#7a2e2a] px-4 py-3 text-white"
          >
            Installer
          </button>
        )}
      </div>
    </div>
  );
}
