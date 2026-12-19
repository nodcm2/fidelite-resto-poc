import { UNDERAGE_MESSAGE, isAtLeast18 } from "./age";
import { sql, withTransaction } from "./db";
import { newId, newRewardCode, newToken } from "./ids";
import { mapCustomer, mapReward, mapSettings } from "./mappers";
import { normalizePhone } from "./phone";
import type { CustomerRecord, RestaurantSettings, RewardRecord, StampResult } from "./types";

const CUSTOMER_COLUMNS = `
  id, first_name, last_name, date_of_birth, phone, stamps, total_visits,
  rewards_available, rewards_redeemed, has_left_google_review, last_scan_at,
  card_token, pending_eleventh_visit, last_scan_key, wallet_enrolled, wallet_apple,
  wallet_google, birthday_notified_year, created_at
`;

export async function getSettings(): Promise<RestaurantSettings> {
  const rows = await sql<{
    restaurant_name: string;
    google_review_url: string;
    demo_mode: boolean;
    cooldown_hours: number;
    qr_token: string;
    logo_url: string | null;
    birthday_offer_enabled: boolean;
    birthday_message: string;
  }>("select restaurant_name, google_review_url, demo_mode, cooldown_hours, qr_token, logo_url, birthday_offer_enabled, birthday_message from restaurant_settings where id = 1");
  if (!rows[0]) {
    throw new Error("Paramètres du restaurant introuvables.");
  }
  return mapSettings(rows[0]);
}

export async function requireQrToken(token: string): Promise<RestaurantSettings> {
  const settings = await getSettings();
  if (token !== settings.qrToken) {
    throw Object.assign(new Error("Ce QR code n'est plus valide. Demandez le QR code actuel au restaurant."), {
      status: 403,
    });
  }
  return settings;
}

export async function getCustomerByCardToken(cardToken: string): Promise<CustomerRecord | null> {
  const rows = await sql(`select ${CUSTOMER_COLUMNS} from customers where card_token = $1`, [cardToken]);
  return rows[0] ? mapCustomer(rows[0] as never) : null;
}

export async function getCustomerByPhone(phone: string): Promise<CustomerRecord | null> {
  const rows = await sql(`select ${CUSTOMER_COLUMNS} from customers where phone = $1`, [phone]);
  return rows[0] ? mapCustomer(rows[0] as never) : null;
}

export async function getCustomerById(id: string): Promise<CustomerRecord | null> {
  const rows = await sql(`select ${CUSTOMER_COLUMNS} from customers where id = $1`, [id]);
  return rows[0] ? mapCustomer(rows[0] as never) : null;
}

export async function listCustomers(): Promise<CustomerRecord[]> {
  const rows = await sql(`select ${CUSTOMER_COLUMNS} from customers order by last_name, first_name`);
  return rows.map((row) => mapCustomer(row as never));
}

export async function listRewards(customerId: string): Promise<RewardRecord[]> {
  const rows = await sql(
    `select id, customer_id, code, status, created_at, redeemed_at
     from rewards where customer_id = $1 order by created_at desc`,
    [customerId],
  );
  return rows.map((row) => mapReward(row as never));
}

export async function registerCustomer(input: {
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phone: string;
}): Promise<CustomerRecord> {
  if (!isAtLeast18(input.dateOfBirth)) {
    throw Object.assign(new Error(UNDERAGE_MESSAGE), { status: 400 });
  }
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw Object.assign(new Error("Numéro de téléphone invalide."), { status: 400 });
  }
  const existing = await getCustomerByPhone(phone);
  if (existing) {
    return existing;
  }
  const id = newId();
  const cardToken = newToken();
  await sql(
    `insert into customers (
      id, first_name, last_name, date_of_birth, phone, card_token
    ) values ($1,$2,$3,$4,$5,$6)`,
    [id, input.firstName.trim(), input.lastName.trim(), input.dateOfBirth, phone, cardToken],
  );
  const created = await getCustomerById(id);
  if (!created) throw new Error("Impossible de créer le compte fidélité.");
  return created;
}

export async function applyVisitStamp(
  customer: CustomerRecord,
  options: { skipCooldown?: boolean; scanKey?: string } = {},
): Promise<StampResult> {
  const settings = await getSettings();
  if (!options.skipCooldown && !settings.demoMode && customer.lastScanAt) {
    const elapsedMs = Date.now() - new Date(customer.lastScanAt).getTime();
    const cooldownMs = settings.cooldownHours * 60 * 60 * 1000;
    if (elapsedMs < cooldownMs) {
      const nextScanAt = new Date(new Date(customer.lastScanAt).getTime() + cooldownMs).toISOString();
      return {
        customer,
        stamped: false,
        rewardUnlocked: false,
        pendingEleventhVisit: customer.pendingEleventhVisit,
        duplicate: false,
        cooldownActive: true,
        cooldownMessage: `Un tampon a déjà été ajouté récemment. Revenez dans ${settings.cooldownHours} heures pour le prochain tampon.`,
        nextScanAt,
      };
    }
  }

  return withTransaction(async (query) => {
    const locked = await query(`select ${CUSTOMER_COLUMNS} from customers where id = $1 for update`, [customer.id]);
    if (!locked[0]) {
      throw new Error("Client introuvable.");
    }
    const current = mapCustomer(locked[0] as never);

    if (options.scanKey && current.lastScanKey === options.scanKey) {
      return {
        customer: current,
        stamped: false,
        rewardUnlocked: false,
        pendingEleventhVisit: current.pendingEleventhVisit,
        duplicate: true,
        cooldownActive: false,
      };
    }

    if (!options.skipCooldown && !settings.demoMode && current.lastScanAt) {
      const elapsedMs = Date.now() - new Date(current.lastScanAt).getTime();
      const cooldownMs = settings.cooldownHours * 60 * 60 * 1000;
      if (elapsedMs < cooldownMs) {
        const nextScanAt = new Date(new Date(current.lastScanAt).getTime() + cooldownMs).toISOString();
        return {
          customer: current,
          stamped: false,
          rewardUnlocked: false,
          pendingEleventhVisit: current.pendingEleventhVisit,
          duplicate: false,
          cooldownActive: true,
          cooldownMessage: `Un tampon a déjà été ajouté récemment. Revenez dans ${settings.cooldownHours} heures pour le prochain tampon.`,
          nextScanAt,
        };
      }
    }

    if (current.stamps >= 10 && current.rewardsAvailable > 0) {
      if (!current.pendingEleventhVisit) {
        await query(
          `update customers
           set pending_eleventh_visit = true,
               total_visits = total_visits + 1,
               last_scan_at = now(),
               last_scan_key = $2
           where id = $1`,
          [current.id, options.scanKey ?? current.lastScanKey],
        );
      } else if (options.scanKey) {
        await query(`update customers set last_scan_key = $2 where id = $1`, [current.id, options.scanKey]);
      }
      const pending = await query(`select ${CUSTOMER_COLUMNS} from customers where id = $1`, [current.id]);
      await query(`update wallet_passes set updated_at = now() where customer_id = $1`, [current.id]);
      return {
        customer: mapCustomer(pending[0] as never),
        stamped: false,
        rewardUnlocked: false,
        pendingEleventhVisit: true,
        duplicate: current.pendingEleventhVisit,
        cooldownActive: false,
      };
    }

    const startingStamps = current.stamps >= 10 && current.rewardsAvailable < 1 ? 0 : current.stamps;
    let stamps = Math.min(startingStamps + 1, 10);
    let rewardsAvailable = current.rewardsAvailable;
    let rewardUnlocked = false;
    if (startingStamps < 10 && stamps >= 10) {
      stamps = 10;
      rewardsAvailable += 1;
      rewardUnlocked = true;
      await query(
        `insert into rewards (id, customer_id, code, status) values ($1, $2, $3, 'available')`,
        [newId(), current.id, newRewardCode()],
      );
    }
    await query(
      `update customers
       set stamps = $2,
           total_visits = total_visits + 1,
           rewards_available = $3,
           last_scan_at = now(),
           last_scan_key = $4
       where id = $1`,
      [current.id, stamps, rewardsAvailable, options.scanKey ?? current.lastScanKey],
    );
    const updated = await query(`select ${CUSTOMER_COLUMNS} from customers where id = $1`, [current.id]);
    await query(`update wallet_passes set updated_at = now() where customer_id = $1`, [current.id]);
    return {
      customer: mapCustomer(updated[0] as never),
      stamped: true,
      rewardUnlocked,
      pendingEleventhVisit: false,
      duplicate: false,
      cooldownActive: false,
    };
  });
}

export async function markGoogleReview(cardToken: string): Promise<CustomerRecord> {
  const customer = await getCustomerByCardToken(cardToken);
  if (!customer) {
    throw Object.assign(new Error("Carte introuvable."), { status: 404 });
  }
  await sql(`update customers set has_left_google_review = true where id = $1`, [customer.id]);
  const updated = await getCustomerById(customer.id);
  if (!updated) throw new Error("Carte introuvable.");
  return updated;
}

export async function creditStamp(customerId: string): Promise<StampResult> {
  const customer = await getCustomerById(customerId);
  if (!customer) {
    throw Object.assign(new Error("Client introuvable."), { status: 404 });
  }
  return applyVisitStamp(customer, { skipCooldown: true });
}

export async function redeemReward(customerId: string): Promise<CustomerRecord> {
  return withTransaction(async (query) => {
    const rows = await query(`select ${CUSTOMER_COLUMNS} from customers where id = $1`, [customerId]);
    if (!rows[0]) {
      throw Object.assign(new Error("Client introuvable."), { status: 404 });
    }
    const customer = mapCustomer(rows[0] as never);
    if (customer.rewardsAvailable < 1) {
      throw Object.assign(new Error("Aucune récompense 15 € n'est disponible pour ce client."), { status: 400 });
    }
    const reward = await query<{ id: string }>(
      `select id from rewards where customer_id = $1 and status = 'available' order by created_at asc limit 1`,
      [customerId],
    );
    if (reward[0]) {
      await query(`update rewards set status = 'redeemed', redeemed_at = now() where id = $1`, [reward[0].id]);
    }
    await query(
      `update customers
       set rewards_available = rewards_available - 1,
           rewards_redeemed = rewards_redeemed + 1,
           stamps = 0,
           pending_eleventh_visit = false
       where id = $1`,
      [customerId],
    );
    await query(`update wallet_passes set updated_at = now() where customer_id = $1`, [customerId]);
    const updated = await query(`select ${CUSTOMER_COLUMNS} from customers where id = $1`, [customerId]);
    return mapCustomer(updated[0] as never);
  });
}

export async function setGoogleReview(customerId: string, value: boolean): Promise<CustomerRecord> {
  await sql(`update customers set has_left_google_review = $2 where id = $1`, [customerId, value]);
  const updated = await getCustomerById(customerId);
  if (!updated) {
    throw Object.assign(new Error("Client introuvable."), { status: 404 });
  }
  return updated;
}

export function publicCustomer(customer: CustomerRecord) {
  return {
    firstName: customer.firstName,
    lastName: customer.lastName,
    stamps: customer.stamps,
    totalVisits: customer.totalVisits,
    rewardsAvailable: customer.rewardsAvailable,
    rewardsRedeemed: customer.rewardsRedeemed,
    hasLeftGoogleReview: customer.hasLeftGoogleReview,
    cardToken: customer.cardToken,
    pendingEleventhVisit: customer.pendingEleventhVisit,
    walletEnrolled: customer.walletEnrolled,
    walletApple: customer.walletApple,
    walletGoogle: customer.walletGoogle,
  };
}

export function extractCardToken(payload: string): string | null {
  const raw = payload.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    const match = url.pathname.match(/\/card\/([^/]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  } catch {
    // Raw card token or custom payload.
  }
  const prefixed = raw.match(/^(?:FIDELITE:|carte:)?([A-Za-z0-9_-]{8,})$/);
  return prefixed?.[1] ?? null;
}
