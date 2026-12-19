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
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [manual, setManual] = useState("");
  const [selected, setSelected] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((response) => response.json())
      .then((payload) => setCustomers(payload.customers ?? []))
      .catch(() => setNotice("Impossible de charger les clients de test."));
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
    if (!payload.trim() || busy) return;
    setBusy(true);
    setNotice(null);
    const response = await fetch("/api/admin/scanner/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, scanKey: crypto.randomUUID() }),
    });
    const body = (await response.json()) as ScanResult;
    setBusy(false);
    if (!response.ok) {
      setNotice(body.error ?? "Scan impossible.");
      return;
    }
    setResult(body);
    if (body.cooldownActive) {
      setNotice(body.cooldownMessage ?? "Un tampon a déjà été ajouté récemment.");
    }
    window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  async function confirmEleventh() {
    if (!result?.customer.id) return;
    setBusy(true);
    const response = await fetch("/api/admin/scanner/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId: result.customer.id }),
    });
    const body = await response.json();
    setBusy(false);
    if (!response.ok) {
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
    setNotice("11e passage confirmé. Le repas 15 € est validé et la carte est remise à 0.");
  }

  async function startCamera() {
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setCameraOn(true);
      scanningRef.current = true;
      const detector = window.BarcodeDetector ? new window.BarcodeDetector({ formats: ["qr_code"] }) : null;
      const tick = async () => {
        if (!scanningRef.current || !videoRef.current || !canvasRef.current) return;
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (video.readyState >= 2) {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const context = canvas.getContext("2d");
          if (context) {
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            let payload = "";
            if (detector) {
              const codes = await detector.detect(canvas);
              payload = codes[0]?.rawValue ?? "";
            } else {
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
        }, 400);
      };
      void tick();
    } catch {
      setNotice("Caméra indisponible. Utilisez le code carte ou un client de test.");
    }
  }

  function onManualSubmit(event: FormEvent) {
    event.preventDefault();
    void submitPayload(manual);
  }

  return (
    <div className="min-h-screen">
      <AppNav current="admin" />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <p className="text-xs uppercase tracking-[0.2em] text-[#7a2e2a]">Caisse</p>
        <h1 className="mt-2 font-serif text-4xl">Scanner Caisse (Caissier)</h1>
        <p className="mt-3 rounded-2xl bg-[#f3e6c8] px-4 py-3 text-sm">
          Anti-fraude : les clients ne peuvent plus s&apos;ajouter un tampon depuis chez eux. Après
          l&apos;inscription, seul le scanner caisse crédite les visites.
        </p>

        <section className="mt-5 rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
          <div className="overflow-hidden rounded-3xl bg-[#1c1410]">
            <video ref={videoRef} className="h-40 w-full object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <button
            className="mt-4 w-full rounded-full bg-[#1c1410] px-4 py-3 text-white"
            onClick={() => void startCamera()}
          >
            {cameraOn ? "Caméra active" : "Activer la caméra"}
          </button>
        </section>

        <section className="mt-4 grid gap-4 md:grid-cols-2">
          <form onSubmit={onManualSubmit} className="rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
            <label htmlFor="manual-card-code" className="block text-sm">
              Code carte / QR manuel
              <input
                id="manual-card-code"
                className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2"
                value={manual}
                onChange={(event) => setManual(event.target.value)}
                placeholder="carte-lucas-bernard"
              />
            </label>
            <button className="mt-3 w-full rounded-full bg-[#7a2e2a] px-4 py-2 text-white">Scanner ce code</button>
          </form>
          <div className="rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
            <label htmlFor="test-customer" className="block text-sm">
              Client de test
              <select
                id="test-customer"
                className="mt-1 w-full rounded-2xl border border-[#e4d5c0] px-3 py-2"
                value={selected}
                onChange={(event) => setSelected(event.target.value)}
              >
                <option value="">Choisir un client</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.cardToken}>
                    {customer.firstName} {customer.lastName} · {customer.stamps}/10
                  </option>
                ))}
              </select>
            </label>
            <button
              className="mt-3 w-full rounded-full bg-[#7a2e2a] px-4 py-2 text-white"
              onClick={() => selected && void submitPayload(selected)}
            >
              Scan rapide
            </button>
          </div>
        </section>

        {notice ? <p className="mt-4 rounded-2xl bg-[#f8d7d3] px-4 py-3 text-sm text-[#7a2e2a]">{notice}</p> : null}

        {result ? (
          <section ref={resultRef} className="mt-4 rounded-[28px] bg-[#fffaf3] p-5 shadow-sm">
            <p className="text-sm text-[#6f6258]">Carte scannée</p>
            <h2 className="font-serif text-3xl">
              {result.customer.firstName} {result.customer.lastName}
            </h2>
            <p className="mt-2 text-lg">{result.customer.stamps} / 10 tampons</p>
            {result.rewardUnlocked ? (
              <p className="mt-2 rounded-2xl bg-[#c4a46a] px-3 py-2 text-sm">
                10/10 atteint — repas offert 15 € débloqué. La carte reste à 10/10.
              </p>
            ) : null}
            {result.stamped ? <p className="mt-2 text-sm">Tampon ajouté. La carte Wallet du client se met à jour.</p> : null}
            {result.needsEleventhConfirm ? (
              <div className="mt-4 rounded-3xl bg-[#7a2e2a] p-4 text-white">
                <p className="font-medium">11e passage à confirmer</p>
                <p className="mt-1 text-sm text-[#f0d9d6]">
                  Le client est à 10/10 avec un repas 15 € actif. Confirmez pour valider la
                  récompense et remettre la carte à 0.
                </p>
                <button
                  className="mt-3 w-full rounded-full bg-[#fffaf3] px-4 py-3 text-[#7a2e2a]"
                  onClick={() => void confirmEleventh()}
                  disabled={busy}
                >
                  Confirmer le 11e passage (15 €) & remettre à 0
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
