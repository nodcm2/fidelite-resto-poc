import type { CustomerRecord, OfferRecord, RestaurantSettings, RewardRecord } from "./types";

type SettingsRow = {
  restaurant_name: string;
  google_review_url: string;
  demo_mode: boolean;
  cooldown_hours: number;
  qr_token: string;
  logo_url: string | null;
  birthday_offer_enabled: boolean;
  birthday_message: string;
};

type CustomerRow = {
  id: string;
  first_name: string;
  last_name: string;
  date_of_birth: string | Date;
  phone: string;
  stamps: number;
  total_visits: number;
  rewards_available: number;
  rewards_redeemed: number;
  has_left_google_review: boolean;
  last_scan_at: string | Date | null;
  card_token: string;
  pending_eleventh_visit: boolean;
  last_scan_key: string | null;
  wallet_enrolled: boolean;
  wallet_apple: boolean;
  wallet_google: boolean;
  birthday_notified_year: number | null;
  created_at: string | Date;
};

type RewardRow = {
  id: string;
  customer_id: string;
  code: string;
  status: "available" | "redeemed";
  created_at: string | Date;
  redeemed_at: string | Date | null;
};

type OfferRow = {
  id: string;
  title: string;
  description: string;
  benefit_code: string;
  expires_at: string | Date | null;
  message_template: string;
  audience_type: string;
  audience_min_stamps: number | null;
  selected_customer_ids: string | null;
  image_url: string | null;
  created_at: string | Date;
};

export function asIsoDate(value: string | Date): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return String(value).slice(0, 10);
}

export function asIsoDateTime(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(value).toISOString();
}

export function mapSettings(row: SettingsRow): RestaurantSettings {
  return {
    restaurantName: row.restaurant_name,
    googleReviewUrl: row.google_review_url,
    demoMode: Boolean(row.demo_mode),
    cooldownHours: Number(row.cooldown_hours),
    qrToken: row.qr_token,
    logoUrl: row.logo_url,
    birthdayOfferEnabled: Boolean(row.birthday_offer_enabled),
    birthdayMessage:
      row.birthday_message ||
      "Joyeux anniversaire {prenom} ! Une pizza gratuite vous attend aujourd'hui au restaurant.",
  };
}

export function mapCustomer(row: CustomerRow): CustomerRecord {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    dateOfBirth: asIsoDate(row.date_of_birth),
    phone: row.phone,
    stamps: Number(row.stamps),
    totalVisits: Number(row.total_visits),
    rewardsAvailable: Number(row.rewards_available),
    rewardsRedeemed: Number(row.rewards_redeemed),
    hasLeftGoogleReview: Boolean(row.has_left_google_review),
    lastScanAt: asIsoDateTime(row.last_scan_at),
    cardToken: row.card_token,
    pendingEleventhVisit: Boolean(row.pending_eleventh_visit),
    lastScanKey: row.last_scan_key,
    walletEnrolled: Boolean(row.wallet_enrolled),
    walletApple: Boolean(row.wallet_apple),
    walletGoogle: Boolean(row.wallet_google),
    birthdayNotifiedYear: row.birthday_notified_year === null ? null : Number(row.birthday_notified_year),
    createdAt: asIsoDateTime(row.created_at) ?? new Date().toISOString(),
  };
}

export function mapReward(row: RewardRow): RewardRecord {
  return {
    id: row.id,
    customerId: row.customer_id,
    code: row.code,
    status: row.status,
    createdAt: asIsoDateTime(row.created_at) ?? new Date().toISOString(),
    redeemedAt: asIsoDateTime(row.redeemed_at),
  };
}

export function mapOffer(row: OfferRow): OfferRecord {
  let selected: string[] = [];
  if (row.selected_customer_ids) {
    try {
      const parsed = JSON.parse(row.selected_customer_ids) as unknown;
      if (Array.isArray(parsed)) {
        selected = parsed.filter((item): item is string => typeof item === "string");
      }
    } catch {
      selected = [];
    }
  }
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    benefitCode: row.benefit_code,
    expiresAt: row.expires_at ? asIsoDate(row.expires_at) : null,
    messageTemplate: row.message_template,
    audienceType: row.audience_type,
    audienceMinStamps: row.audience_min_stamps === null ? null : Number(row.audience_min_stamps),
    selectedCustomerIds: selected,
    imageUrl: row.image_url,
    createdAt: asIsoDateTime(row.created_at) ?? new Date().toISOString(),
  };
}
