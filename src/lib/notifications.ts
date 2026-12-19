import { sql } from "./db";
import { newId } from "./ids";
import { resolveAudience, getOffer } from "./admin";
import { getSettings, listCustomers } from "./loyalty";
import { renderOfferMessage } from "./messaging";
import { touchWalletPass, walletPushConfigured } from "./wallet";
import type { CustomerRecord, OfferRecord, WalletNotificationRecord } from "./types";

function mapNotification(row: {
  id: string;
  customer_id: string;
  offer_id: string | null;
  kind: "offer" | "birthday" | "stamp";
  title: string;
  body: string;
  status: string;
  created_at: string | Date;
  read_at: string | Date | null;
}): WalletNotificationRecord {
  return {
    id: row.id,
    customerId: row.customer_id,
    offerId: row.offer_id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
  };
}

export async function listCustomerNotifications(customerId: string): Promise<WalletNotificationRecord[]> {
  const rows = await sql<{
    id: string;
    customer_id: string;
    offer_id: string | null;
    kind: "offer" | "birthday" | "stamp";
    title: string;
    body: string;
    status: string;
    created_at: string | Date;
    read_at: string | Date | null;
  }>(
    `select id, customer_id, offer_id, kind, title, body, status, created_at, read_at
     from wallet_notifications
     where customer_id = $1
     order by created_at desc
     limit 20`,
    [customerId],
  );
  return rows.map(mapNotification);
}

async function deliverWalletPush(customer: CustomerRecord): Promise<string> {
  await touchWalletPass(customer.id);
  if (!walletPushConfigured()) {
    return "delivered_wallet_poc";
  }
  // Production adapters: APNs pass update and Google Wallet object message.
  // The POC records the attempt and still stores the notification for the web card.
  return "delivered_wallet_adapter";
}

export async function createWalletNotification(input: {
  customer: CustomerRecord;
  title: string;
  body: string;
  kind: "offer" | "birthday" | "stamp";
  offerId?: string | null;
}): Promise<WalletNotificationRecord> {
  const status = await deliverWalletPush(input.customer);
  const id = newId();
  await sql(
    `insert into wallet_notifications (id, customer_id, offer_id, kind, title, body, status)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [id, input.customer.id, input.offerId ?? null, input.kind, input.title, input.body, status],
  );
  const rows = await sql<{
    id: string;
    customer_id: string;
    offer_id: string | null;
    kind: "offer" | "birthday" | "stamp";
    title: string;
    body: string;
    status: string;
    created_at: string | Date;
    read_at: string | Date | null;
  }>(`select * from wallet_notifications where id = $1`, [id]);
  return mapNotification(rows[0]);
}

export async function sendOfferWalletPush(offer: OfferRecord) {
  const audience = await resolveAudience(offer);
  const campaignId = newId();
  await sql(
    `insert into campaigns (id, offer_id, mode, audience_type, recipient_count)
     values ($1,$2,'wallet',$3,$4)`,
    [campaignId, offer.id, offer.audienceType, audience.length],
  );
  const notifications = [];
  for (const customer of audience) {
    const body = renderOfferMessage(offer.messageTemplate, {
      prenom: customer.firstName,
      tampons: customer.stamps,
      offre: offer.title,
    });
    const notification = await createWalletNotification({
      customer,
      title: offer.title,
      body,
      kind: "offer",
      offerId: offer.id,
    });
    await sql(
      `insert into campaign_deliveries (id, campaign_id, offer_id, customer_id, channel, status, message_body)
       values ($1,$2,$3,$4,'wallet',$5,$6)`,
      [newId(), campaignId, offer.id, customer.id, notification.status, body],
    );
    notifications.push(notification);
  }
  return { campaignId, recipientCount: audience.length, notifications };
}

export async function sendOfferWalletPushById(offerId: string) {
  const offer = await getOffer(offerId);
  if (!offer) {
    throw Object.assign(new Error("Offre introuvable."), { status: 404 });
  }
  return sendOfferWalletPush(offer);
}

function isBirthdayToday(dateOfBirth: string, today = new Date()): boolean {
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return dateOfBirth.slice(5, 10) === `${month}-${day}`;
}

export async function sendBirthdayWalletPushes(today = new Date()) {
  const settings = await getSettings();
  if (!settings.birthdayOfferEnabled) {
    return { enabled: false, sent: 0, skipped: 0, customers: [] as string[] };
  }
  const year = today.getFullYear();
  const customers = (await listCustomers()).filter(
    (customer) => customer.walletEnrolled && isBirthdayToday(customer.dateOfBirth, today),
  );
  let sent = 0;
  let skipped = 0;
  const names: string[] = [];
  for (const customer of customers) {
    const existing = await sql<{ id: string }>(
      `select id from birthday_dispatches where customer_id = $1 and year = $2`,
      [customer.id, year],
    );
    if (existing[0] || customer.birthdayNotifiedYear === year) {
      skipped += 1;
      continue;
    }
    const body = renderOfferMessage(settings.birthdayMessage, {
      prenom: customer.firstName,
      tampons: customer.stamps,
      offre: "Anniversaire",
    });
    const notification = await createWalletNotification({
      customer,
      title: "Joyeux anniversaire",
      body,
      kind: "birthday",
    });
    await sql(
      `insert into birthday_dispatches (id, customer_id, year, notification_id)
       values ($1,$2,$3,$4)`,
      [newId(), customer.id, year, notification.id],
    );
    await sql(`update customers set birthday_notified_year = $2 where id = $1`, [customer.id, year]);
    sent += 1;
    names.push(`${customer.firstName} ${customer.lastName}`);
  }
  return { enabled: true, sent, skipped, customers: names };
}

export async function listCampaignHistory() {
  return sql<{
    id: string;
    mode: string;
    audience_type: string;
    recipient_count: number;
    created_at: string | Date;
    title: string | null;
  }>(
    `select c.id, c.mode, c.audience_type, c.recipient_count, c.created_at, o.title
     from campaigns c
     left join offers o on o.id = c.offer_id
     order by c.created_at desc
     limit 20`,
  );
}
