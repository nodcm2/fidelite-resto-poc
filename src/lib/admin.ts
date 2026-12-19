import { ageOn } from "./age";
import { sql } from "./db";
import { newId, newToken } from "./ids";
import { mapCustomer, mapOffer } from "./mappers";
import { renderOfferMessage, smsLink, whatsappLink } from "./messaging";
import { formatPhoneDisplay } from "./phone";
import type { CustomerRecord, OfferRecord } from "./types";

export async function getAdminStats() {
  const [customers, stamps, pending, redeemed, reviews] = await Promise.all([
    sql<{ count: string }>("select count(*)::text as count from customers"),
    sql<{ total: string }>("select coalesce(sum(total_visits),0)::text as total from customers"),
    sql<{ total: string }>("select coalesce(sum(rewards_available),0)::text as total from customers"),
    sql<{ total: string }>("select coalesce(sum(rewards_redeemed),0)::text as total from customers"),
    sql<{ reviewed: string; total: string }>(
      "select count(*) filter (where has_left_google_review)::text as reviewed, count(*)::text as total from customers",
    ),
  ]);
  const total = Number(reviews[0]?.total ?? 0);
  const reviewed = Number(reviews[0]?.reviewed ?? 0);
  return {
    totalCustomers: Number(customers[0]?.count ?? 0),
    stampsDistributed: Number(stamps[0]?.total ?? 0),
    rewardsPending: Number(pending[0]?.total ?? 0),
    rewardsRedeemed: Number(redeemed[0]?.total ?? 0),
    googleReviewRate: total === 0 ? 0 : Math.round((reviewed / total) * 100),
    googleReviews: reviewed,
  };
}

export function serializeAdminCustomer(customer: CustomerRecord) {
  return {
    id: customer.id,
    firstName: customer.firstName,
    lastName: customer.lastName,
    dateOfBirth: customer.dateOfBirth,
    age: ageOn(customer.dateOfBirth),
    phone: customer.phone,
    phoneDisplay: formatPhoneDisplay(customer.phone),
    stamps: customer.stamps,
    totalVisits: customer.totalVisits,
    rewardsAvailable: customer.rewardsAvailable,
    rewardsRedeemed: customer.rewardsRedeemed,
    hasLeftGoogleReview: customer.hasLeftGoogleReview,
    lastScanAt: customer.lastScanAt,
    cardToken: customer.cardToken,
    pendingEleventhVisit: customer.pendingEleventhVisit,
    walletEnrolled: customer.walletEnrolled,
    walletApple: customer.walletApple,
    walletGoogle: customer.walletGoogle,
  };
}

export async function listOffers(): Promise<OfferRecord[]> {
  const rows = await sql("select * from offers order by created_at desc");
  return rows.map((row) => mapOffer(row as never));
}

export async function getOffer(id: string): Promise<OfferRecord | null> {
  const rows = await sql("select * from offers where id = $1", [id]);
  return rows[0] ? mapOffer(rows[0] as never) : null;
}

export async function createOffer(input: {
  title: string;
  description: string;
  benefitCode: string;
  expiresAt?: string | null;
  messageTemplate: string;
  audienceType: string;
  audienceMinStamps?: number | null;
  selectedCustomerIds?: string[];
  imageUrl?: string | null;
}): Promise<OfferRecord> {
  const id = newId();
  await sql(
    `insert into offers (
      id, title, description, benefit_code, expires_at, message_template,
      audience_type, audience_min_stamps, selected_customer_ids, image_url
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      id,
      input.title,
      input.description,
      input.benefitCode,
      input.expiresAt || null,
      input.messageTemplate,
      input.audienceType,
      input.audienceType === "min_stamps" ? (input.audienceMinStamps ?? 0) : null,
      input.audienceType === "manual" ? JSON.stringify(input.selectedCustomerIds ?? []) : null,
      input.imageUrl || null,
    ],
  );
  const offer = await getOffer(id);
  if (!offer) throw new Error("Impossible de créer l'offre.");
  return offer;
}

export async function resolveAudience(offer: OfferRecord): Promise<CustomerRecord[]> {
  const rows = await sql(
    `select id, first_name, last_name, date_of_birth, phone, stamps, total_visits,
            rewards_available, rewards_redeemed, has_left_google_review, last_scan_at,
            card_token, pending_eleventh_visit, last_scan_key, wallet_enrolled, wallet_apple,
            wallet_google, birthday_notified_year, created_at
     from customers order by last_name, first_name`,
  );
  const customers = rows.map((row) => mapCustomer(row as never));
  const month = new Date().getMonth() + 1;
  switch (offer.audienceType) {
    case "min_stamps":
    case "near":
      return customers.filter(
        (customer) => customer.walletEnrolled && customer.stamps >= (offer.audienceMinStamps ?? 8),
      );
    case "birthdays":
      return customers.filter(
        (customer) => customer.walletEnrolled && Number(customer.dateOfBirth.slice(5, 7)) === month,
      );
    case "reward":
      return customers.filter((customer) => customer.walletEnrolled && customer.rewardsAvailable > 0);
    case "inactive": {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      return customers.filter((customer) => {
        if (!customer.walletEnrolled) return false;
        if (!customer.lastScanAt) return true;
        return new Date(customer.lastScanAt).getTime() < cutoff;
      });
    }
    case "manual":
      return customers.filter(
        (customer) => customer.walletEnrolled && offer.selectedCustomerIds.includes(customer.id),
      );
    default:
      return customers.filter((customer) => customer.walletEnrolled);
  }
}

export async function listDeliveries(offerId: string) {
  return sql<{
    id: string;
    customer_id: string;
    channel: string;
    status: string;
    sent_at: string;
  }>(
    `select id, customer_id, channel, status, sent_at
     from campaign_deliveries where offer_id = $1 order by sent_at desc`,
    [offerId],
  );
}

export function dispatchLinks(customer: CustomerRecord, offer: OfferRecord) {
  const message = renderOfferMessage(offer.messageTemplate, {
    prenom: customer.firstName,
    tampons: customer.stamps,
    offre: offer.title,
  });
  return {
    message,
    whatsappUrl: whatsappLink(customer.phone, message),
    smsUrl: smsLink(customer.phone, message),
  };
}

export async function markDelivery(input: {
  offerId: string;
  customerId: string;
  channel: "whatsapp" | "sms";
  message: string;
}) {
  await sql(
    `insert into campaign_deliveries (id, offer_id, customer_id, channel, status, message_body)
     values ($1,$2,$3,$4,'opened',$5)`,
    [newId(), input.offerId, input.customerId, input.channel, input.message],
  );
}

export async function simulateCampaign(offer: OfferRecord) {
  const audience = await resolveAudience(offer);
  const campaignId = newId();
  await sql(
    `insert into campaigns (id, offer_id, mode, audience_type, recipient_count)
     values ($1,$2,'simulated',$3,$4)`,
    [campaignId, offer.id, offer.audienceType, audience.length],
  );
  for (const customer of audience) {
    const { message } = dispatchLinks(customer, offer);
    await sql(
      `insert into campaign_deliveries (id, campaign_id, offer_id, customer_id, channel, status, message_body)
       values ($1,$2,$3,$4,'simulated','logged',$5)`,
      [newId(), campaignId, offer.id, customer.id, message],
    );
  }
  return { campaignId, recipientCount: audience.length };
}

export async function rotateQrToken(): Promise<string> {
  const token = newToken();
  await sql(`update restaurant_settings set qr_token = $1, updated_at = now() where id = 1`, [token]);
  return token;
}

export async function updateSettings(input: {
  restaurantName: string;
  googleReviewUrl: string;
  demoMode: boolean;
  cooldownHours: number;
  logoUrl?: string | null;
  birthdayOfferEnabled?: boolean;
  birthdayMessage?: string;
}) {
  await sql(
    `update restaurant_settings
     set restaurant_name = $1,
         google_review_url = $2,
         demo_mode = $3,
         cooldown_hours = $4,
         logo_url = $5,
         birthday_offer_enabled = $6,
         birthday_message = $7,
         updated_at = now()
     where id = 1`,
    [
      input.restaurantName,
      input.googleReviewUrl,
      input.demoMode,
      input.cooldownHours,
      input.logoUrl || null,
      input.birthdayOfferEnabled ?? true,
      input.birthdayMessage?.trim() ||
        "Joyeux anniversaire {prenom} ! Une pizza gratuite vous attend aujourd'hui au restaurant.",
    ],
  );
}
