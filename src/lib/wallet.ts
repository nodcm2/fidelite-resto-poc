import { createHash, createSign, randomBytes } from "node:crypto";
import { sql } from "./db";
import { newId, newToken } from "./ids";
import { getCustomerByCardToken, getSettings } from "./loyalty";
import type { CustomerRecord } from "./types";

export type WalletPlatform = "apple" | "google";

export function appleWalletConfigured(): boolean {
  return Boolean(
    process.env.APPLE_PASS_TYPE_ID?.trim() &&
      process.env.APPLE_TEAM_ID?.trim() &&
      process.env.APPLE_PASS_CERT?.trim() &&
      process.env.APPLE_PASS_KEY?.trim() &&
      process.env.APPLE_WWDR_CERT?.trim(),
  );
}

export function googleWalletConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_WALLET_ISSUER_ID?.trim() &&
      process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY?.trim(),
  );
}

export function walletPushConfigured(): boolean {
  return Boolean(
    (process.env.APPLE_APNS_KEY_ID?.trim() && process.env.APPLE_APNS_KEY?.trim()) ||
      googleWalletConfigured(),
  );
}

export async function ensureWalletPass(customer: CustomerRecord) {
  const existing = await sql<{
    customer_id: string;
    serial_number: string;
    authentication_token: string;
  }>("select customer_id, serial_number, authentication_token from wallet_passes where customer_id = $1", [
    customer.id,
  ]);
  if (existing[0]) return existing[0];
  const serial = customer.cardToken;
  const auth = newToken(24);
  await sql(
    `insert into wallet_passes (customer_id, serial_number, authentication_token)
     values ($1, $2, $3)
     on conflict (customer_id) do nothing`,
    [customer.id, serial, auth],
  );
  const created = await sql<{
    customer_id: string;
    serial_number: string;
    authentication_token: string;
  }>("select customer_id, serial_number, authentication_token from wallet_passes where customer_id = $1", [
    customer.id,
  ]);
  return created[0];
}

export async function markWalletEnrolled(cardToken: string, platform: WalletPlatform) {
  const customer = await getCustomerByCardToken(cardToken);
  if (!customer) {
    throw Object.assign(new Error("Carte introuvable."), { status: 404 });
  }
  await ensureWalletPass(customer);
  if (platform === "apple") {
    await sql(
      `update customers set wallet_enrolled = true, wallet_apple = true where id = $1`,
      [customer.id],
    );
  } else {
    await sql(
      `update customers set wallet_enrolled = true, wallet_google = true where id = $1`,
      [customer.id],
    );
  }
  return getCustomerByCardToken(cardToken);
}

export async function touchWalletPass(customerId: string) {
  await sql(`update wallet_passes set updated_at = now() where customer_id = $1`, [customerId]);
}

export async function getWalletPassBySerial(serial: string) {
  const rows = await sql<{
    customer_id: string;
    serial_number: string;
    authentication_token: string;
    updated_at: string | Date;
  }>("select customer_id, serial_number, authentication_token, updated_at from wallet_passes where serial_number = $1", [
    serial,
  ]);
  return rows[0] ?? null;
}

function pem(value: string): string {
  return value.includes("\\n") ? value.replace(/\\n/g, "\n") : value;
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(files: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name);
    const crc = crc32(file.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(file.data.length, 18);
    local.writeUInt32LE(file.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    const localFull = Buffer.concat([local, name, file.data]);
    locals.push(localFull);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(file.data.length, 20);
    central.writeUInt32LE(file.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(Buffer.concat([central, name]));
    offset += localFull.length;
  }
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...locals, centralDir, end]);
}

function tinyPng(): Buffer {
  // 1x1 PNG, used as a placeholder icon when no restaurant logo file is bundled.
  return Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

async function latestOfferLabel(customerId: string): Promise<string> {
  const rows = await sql<{ body: string }>(
    `select body from wallet_notifications where customer_id = $1 order by created_at desc limit 1`,
    [customerId],
  );
  return rows[0]?.body || "Aucune offre récente";
}

export async function buildApplePassPayload(customer: CustomerRecord, origin: string) {
  const settings = await getSettings();
  const pass = await ensureWalletPass(customer);
  const latestOffer = await latestOfferLabel(customer.id);
  const reviewUrl = settings.googleReviewUrl;
  return {
    formatVersion: 1,
    passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID?.trim() || "pass.com.fidelite.poc",
    serialNumber: pass.serial_number,
    teamIdentifier: process.env.APPLE_TEAM_ID?.trim() || "POC",
    organizationName: settings.restaurantName,
    description: `Carte fidélité ${settings.restaurantName}`,
    logoText: settings.restaurantName,
    foregroundColor: "rgb(255, 250, 243)",
    backgroundColor: "rgb(28, 20, 16)",
    labelColor: "rgb(232, 215, 176)",
    authenticationToken: pass.authentication_token,
    webServiceURL: `${origin}/api/wallet/apple`,
    barcodes: [
      {
        format: "PKBarcodeFormatQR",
        message: `${origin}/card/${customer.cardToken}`,
        messageEncoding: "iso-8859-1",
      },
    ],
    storeCard: {
      headerFields: [{ key: "stamps", label: "Tampons", value: `${customer.stamps} / 10` }],
      secondaryFields: [
        { key: "member", label: "Membre", value: `${customer.firstName} ${customer.lastName}` },
        {
          key: "reward",
          label: "Récompense",
          value: customer.rewardsAvailable > 0 ? "Repas 15 €" : "10 tampons = 15 €",
        },
      ],
      auxiliaryFields: [{ key: "offer", label: "Offre", value: latestOffer }],
      backFields: [
        {
          key: "review",
          label: "Avis Google",
          value: "Laisser un avis sur Google",
          attributedValue: `<a href="${escapeHtml(reviewUrl)}">Laisser un avis sur Google</a>`,
        },
      ],
    },
  };
}

export async function buildSignedApplePass(customer: CustomerRecord, origin: string): Promise<Buffer | null> {
  if (!appleWalletConfigured()) return null;
  const passJson = Buffer.from(JSON.stringify(await buildApplePassPayload(customer, origin)));
  const icon = tinyPng();
  const manifest = {
    "pass.json": createHash("sha1").update(passJson).digest("hex"),
    "icon.png": createHash("sha1").update(icon).digest("hex"),
    "logo.png": createHash("sha1").update(icon).digest("hex"),
  };
  const manifestBuf = Buffer.from(JSON.stringify(manifest));
  const signer = createSign("RSA-SHA256");
  signer.update(manifestBuf);
  signer.end();
  // Apple expects a detached PKCS#7 signature. Node can emit a PEM signature;
  // a production deployment should replace this with a full PKCS#7 signer.
  const signature = signer.sign({
    key: pem(process.env.APPLE_PASS_KEY ?? ""),
    passphrase: process.env.APPLE_PASS_KEY_PASSPHRASE || undefined,
  });
  return zipStore([
    { name: "pass.json", data: passJson },
    { name: "manifest.json", data: manifestBuf },
    { name: "signature", data: signature },
    { name: "icon.png", data: icon },
    { name: "logo.png", data: icon },
  ]);
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export async function buildGoogleLoyaltyObject(customer: CustomerRecord, origin: string) {
  const settings = await getSettings();
  const issuerId = process.env.GOOGLE_WALLET_ISSUER_ID?.trim() || "poc-issuer";
  const latestOffer = await latestOfferLabel(customer.id);
  return {
    id: `${issuerId}.${customer.cardToken}`,
    classId: `${issuerId}.fidelite_resto`,
    state: "ACTIVE",
    accountName: `${customer.firstName} ${customer.lastName}`,
    accountId: customer.cardToken,
    loyaltyPoints: { label: "Tampons", balance: { string: `${customer.stamps} / 10` } },
    barcode: { type: "QR_CODE", value: `${origin}/card/${customer.cardToken}` },
    textModulesData: [
      {
        header: "Récompense",
        body: customer.rewardsAvailable > 0 ? "Repas offert 15 € disponible" : "10 tampons = repas offert 15 €",
        id: "reward",
      },
      {
        header: "Offre",
        body: latestOffer,
        id: "offer",
      },
    ],
    linksModuleData: {
      uris: [
        {
          uri: settings.googleReviewUrl,
          description: "Laisser un avis sur Google",
          id: "google_review",
        },
      ],
    },
  };
}

export async function buildGoogleSaveUrl(customer: CustomerRecord, origin: string): Promise<string | null> {
  if (!googleWalletConfigured()) return null;
  const loyaltyObject = await buildGoogleLoyaltyObject(customer, origin);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = {
    iss: process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL!.trim(),
    aud: "google",
    typ: "savetowallet",
    iat: Math.floor(Date.now() / 1000),
    origins: [origin],
    payload: {
      loyaltyObjects: [loyaltyObject],
    },
  };
  const body = `${header}.${base64url(JSON.stringify(claims))}`;
  const signer = createSign("RSA-SHA256");
  signer.update(body);
  signer.end();
  const signature = signer.sign(pem(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY ?? ""));
  return `https://pay.google.com/gp/v/save/${body}.${base64url(signature)}`;
}

export async function registerWalletDevice(input: {
  deviceLibraryId: string;
  passTypeId: string;
  serialNumber: string;
  pushToken: string;
  authenticationToken: string;
}) {
  const pass = await getWalletPassBySerial(input.serialNumber);
  if (!pass || pass.authentication_token !== input.authenticationToken) {
    throw Object.assign(new Error("Pass non autorisé."), { status: 401 });
  }
  await sql(
    `insert into wallet_devices (id, device_library_id, push_token, customer_id, pass_type_id, serial_number)
     values ($1,$2,$3,$4,$5,$6)
     on conflict (device_library_id, pass_type_id, serial_number)
     do update set push_token = excluded.push_token, updated_at = now()`,
    [newId(), input.deviceLibraryId, input.pushToken, pass.customer_id, input.passTypeId, input.serialNumber],
  );
}

export async function unregisterWalletDevice(input: {
  deviceLibraryId: string;
  passTypeId: string;
  serialNumber: string;
  authenticationToken: string;
}) {
  const pass = await getWalletPassBySerial(input.serialNumber);
  if (!pass || pass.authentication_token !== input.authenticationToken) {
    throw Object.assign(new Error("Pass non autorisé."), { status: 401 });
  }
  await sql(
    `delete from wallet_devices
     where device_library_id = $1 and pass_type_id = $2 and serial_number = $3`,
    [input.deviceLibraryId, input.passTypeId, input.serialNumber],
  );
}

export function newWalletAuthToken() {
  return randomBytes(24).toString("base64url");
}
