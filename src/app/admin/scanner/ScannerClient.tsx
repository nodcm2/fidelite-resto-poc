"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AppNav } from "@/components/AppNav";

type Customer = {
  id: string;
  firstName: string;
  lastName: string;
  stamps: number;
  rewardsAvailable: number;
  cardToken: string;
  pendingEleventhVisit?: boolean;
};

type ScanResult = {
  customer: Customer;
  stamped: boolean;
  rewardUnlocked: boolean;
  needsEleventhConfirm: boolean;
  cooldownActive: boolean;
  cooldownMessage?: string | null;
  error?: string;
};

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats: string[] }) => {
      detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>>;
    };
  }
}

export function ScannerClient() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);
  const scanningRef = useRef(false);
  const lastPayloadRef = useRef<string>("");
  const busyRef = useRef(false);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [manual, setManual] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [detectorLabel, setDetectorLabel] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"error" | "success">("error");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function loadCustomers() {
    const payload = await fetch("/api/admin/overview").then((response) => response.json());
    setCustomers(payload.customers ?? []);
  }

  useEffect(() => {
    loadCustomers().catch(() => setNotice("Impossible de charger les clients de test."));
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    return () => {
      scanningRef.current = false;
      const stream = video?.srcObject as MediaStream | null;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function submitPayload(payload: string) {
    if (!payload.trim() || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    setNoticeTone("error");
    const response = await fetch("/api/admin/scanner/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, scanKey: crypto.randomUUID() }),
    });
    const body = (await response.json()) as ScanResult;
    busyRef.current = false;
    setBusy(false);
    if (!response.ok) {
      setNoticeTone("error");
      setNotice(body.error ?? "Scan impossible.");
      return;
    }
    setResult(body);
    notifyScanSuccess();
    if (body.cooldownActive) {
      setNoticeTone("error");
      setNotice(body.cooldownMessage ?? "Un tampon a déjà été ajouté récemment.");
    }
    void loadCustomers().catch(() => undefined);
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function confirmEleventh() {
    if (!result?.customer.id) return;
    busyRef.current = true;
    setBusy(true);
    const response = await fetch("/api/admin/scanner/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: result.customer.id }),
    });
    const body = await response.json();
    busyRef.current = false;
    setBusy(false);
    if (!response.ok) {
      setNoticeTone("error");
      setNotice(body.error ?? "Confirmation impossible.");
      return;
    }
    setResult({
      customer: body.customer,
      stamped: false,
      rewardUnlocked: false,
      needsEleventhConfirm: false,
      cooldownActive: false,
    });
    setNoticeTone("success");
    setNotice("11e visite confirmée. Le repas 15 € est validé et la carte est remise à 0/10.");
    void loadCustomers().catch(() => undefined);
  }

  function notifyScanSuccess() {
    try {
      navigator.vibrate?.(40);
    } catch {
      // Haptics are optional.
    }
    try {
      const AudioContextClass = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      const context = new AudioContextClass();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 880;
      gain.gain.value = 0.05;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.12);
    } catch {
      // Audio feedback is optional.
    }
  }

  function stopCamera() {
    scanningRef.current = false;
    const stream = videoRef.current?.srcObject as MediaStream | null;
    stream?.getTracks().forEach((track) => track.stop());
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
    setDetectorLabel(null);
  }

  async function startCamera() {
    setNotice(null);
    setNoticeTone("error");
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: "environment" } },
        });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({ video: true });
        }
      }
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraOn(true);
      scanningRef.current = true;
      const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
      setDetectorLabel(detector ? "BarcodeDetector + jsQR" : "jsQR");
      const tick = async () => {
        if (!scanningRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState >= 2) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const context = canvas.getContext("2d", { willReadFrequently: true });
          if (context && canvas.width > 0 && canvas.height > 0) {
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            let payload = "";
            if (detector) {
              try {
                const codes = await detector.detect(canvas);
                payload = codes[0]?.rawValue ?? "";
              } catch {
                payload = "";
              }
            }
            if (!payload) {
              const image = context.getImageData(0, 0, canvas.width, canvas.height);
              payload = jsQR(image.data, image.width, image.height)?.data ?? "";
            }
            if (payload && payload !== lastPayloadRef.current) {
              lastPayloadRef.current = payload;
              await submitPayload(payload);
            }
          }
        }
        window.setTimeout(() => {
          void tick();
        }, 350);
      };
      void tick();
    } catch {
      setNoticeTone("error");
      setNotice("Caméra indisponible. Saisissez le code carte ou simulez le scan d'un client de démonstration.");
    }
  }

  function onManualSubmit(event: FormEvent) {
    event.preventDefault();
    void submitPayload(manual);
  }

  return (
    <div className="min-h-screen overflow-x-hidden">
      <AppNav current="scanner" />
      <main className="mx-auto max-w-3xl px-4 py-4 pb-24 md:py-6 md:pb-10">
        <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">Caisse</p>
        <h1 className="mt-1 font-serif text-3xl md:text-4xl">Scanner Caisse (Caissier)</h1>

        <section className="mt-3 -mx-4 bg-[#fffaf3] py-3 shadow-sm md:mx-0 md:mt-5 md:rounded-[28px] md:p-5">
          <div className="relative overflow-hidden bg-[#1c1410] md:rounded-3xl">
            <video ref={videoRef} className="h-[58vw] max-h-[420px] min-h-[240px] w-full object-cover md:h-96" muted playsInline autoPlay />
            <canvas ref={canvasRef} className="hidden" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-40 w-40 rounded-[28px] border-4 border-[#e8d7b0] shadow-[0_0_0_999px_rgba(28,20,16,0.35)] md:h-56 md:w-56" />
            </div>
          </div>
          <div className="px-4 md:px-0">
            <button
              className="mt-3 min-h-11 w-full rounded-full bg-[#1c1410] px-4 py-3 text-white"
              onClick={() => (cameraOn ? stopCamera() : void startCamera())}
            >
              {cameraOn ? "Arrêter la caméra arrière" : "Activer la caméra arrière"}
            </button>
            {detectorLabel ? (
              <p className="mt-2 text-center text-xs text-[#6f6258]">Détection QR : {detectorLabel}</p>
            ) : (
              <p className="mt-2 text-center text-xs text-[#6f6258]">
                Présentez le QR Wallet du client dans le cadre. jsQR prend le relais si besoin.
              </p>
            )}
          </div>
        </section>

        <p className="mt-4 text-sm text-[#6f6258]">
          Chaque scan ajoute +1 tampon. À 10/10, le repas 15 € est débloqué. À la 11e visite,
          confirmez la récompense pour remettre la carte à 0/10.
        </p>
        <p className="mt-3 rounded-2xl bg-[#f3e6c8] px-4 py-3 text-sm">
          Anti-fraude : seul le scanner caisse crédite les visites après l&apos;inscription.
        </p>

        <section className="mt-4 rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
          <h2 className="font-serif text-2xl">2. Saisie manuelle</h2>
          <p className="mt-2 text-sm text-[#6f6258]">
            Si la caméra n&apos;est pas disponible, collez l&apos;URL de la carte ou le jeton, par
            exemple <code>carte-lucas-bernard</code>.
          </p>
          <form onSubmit={onManualSubmit} className="mt-4">
            <label htmlFor="manual-card-code" className="block text-sm">
              QR / jeton de carte
              <input
                id="manual-card-code"
                className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-3"
                value={manual}
                onChange={(event) => setManual(event.target.value)}
                placeholder="https://…/card/carte-lucas-bernard ou carte-lucas-bernard"
              />
            </label>
            <button
              disabled={busy || !manual.trim()}
              className="mt-3 min-h-11 w-full rounded-full bg-[#7a2e2a] px-4 py-3 text-white disabled:opacity-60"
            >
              Scanner ce code
            </button>
          </form>
        </section>

        <section className="mt-4 rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
          <h2 className="font-serif text-2xl">3. Clients de démonstration</h2>
          <p className="mt-2 text-sm text-[#6f6258]">
            Sans webcam, simulez immédiatement le scan du QR Wallet d&apos;un client déjà inscrit.
          </p>
          <div className="mt-4 grid gap-2">
            {customers.map((customer) => (
              <button
                key={customer.id}
                type="button"
                disabled={busy}
                onClick={() => void submitPayload(customer.cardToken)}
                className="min-h-11 rounded-2xl border border-[#e4d5c0] bg-white px-4 py-3 text-left text-sm disabled:opacity-60"
              >
                Simuler le scan de la carte de {customer.firstName} {customer.lastName}
                <span className="mt-1 block text-[#6f6258]">
                  {customer.stamps}/10 tampons
                  {customer.rewardsAvailable > 0 ? " · repas 15 € disponible" : ""}
                  {customer.pendingEleventhVisit ? " · 11e visite à confirmer" : ""}
                </span>
              </button>
            ))}
          </div>
        </section>

        {notice ? (
          <p
            className={`mt-4 rounded-2xl px-4 py-3 text-sm ${
              noticeTone === "success" ? "bg-[#dce8d8] text-[#3f5344]" : "bg-[#f8d7d3] text-[#7a2e2a]"
            }`}
            role="alert"
          >
            {notice}
          </p>
        ) : null}

        {result ? (
          <section ref={resultRef} className="mt-4 rounded-[28px] border-2 border-[#7a2e2a] bg-[#fffaf3] p-5 shadow-sm">
            <p className="text-sm uppercase tracking-[0.18em] text-[#7a2e2a]">Résultat du scan</p>
            <h2 className="mt-2 font-serif text-3xl">
              {result.customer.firstName} {result.customer.lastName}
            </h2>
            <p className="mt-3 text-4xl font-medium">{result.customer.stamps} / 10</p>
            {result.stamped ? (
              <p className="mt-3 rounded-2xl bg-[#f3e6c8] px-3 py-2 text-sm">
                Tampon ajouté. La carte Wallet du client se met à jour.
              </p>
            ) : null}
            {result.rewardUnlocked || (result.customer.stamps >= 10 && result.customer.rewardsAvailable > 0 && !result.needsEleventhConfirm) ? (
              <p className="mt-3 rounded-2xl bg-[#c4a46a] px-3 py-2 text-sm">
                10/10 atteint — le repas offert 15 € est débloqué. La carte reste à 10/10.
              </p>
            ) : null}
            {result.needsEleventhConfirm ? (
              <div className="mt-4 rounded-3xl bg-[#7a2e2a] p-4 text-white">
                <p className="font-medium">11e visite à confirmer</p>
                <p className="mt-1 text-sm text-[#f0d9d6]">
                  Le client est à 10/10 avec un repas 15 € actif. Confirmez pour valider la
                  récompense et remettre la carte à 0/10.
                </p>
                <button
                  className="mt-3 min-h-11 w-full rounded-full bg-[#fffaf3] px-4 py-3 text-[#7a2e2a]"
                  onClick={() => void confirmEleventh()}
                  disabled={busy}
                >
                  Confirmer la 11e visite et remettre à 0/10
                </button>
              </div>
            ) : null}
          </section>
        ) : null}

        <a href="/admin" className="mt-6 inline-block text-sm underline">
          Retour à l&apos;admin
        </a>
      </main>
    </div>
  );
}
