import type { QueryFn } from "./db";
import { newId } from "./ids";

const DEMO_QR_TOKEN = "fidelite-poc-qr";

export async function seedIfEmpty(query: QueryFn): Promise<void> {
  await query(
    `insert into restaurant_settings
      (id, restaurant_name, google_review_url, demo_mode, cooldown_hours, qr_token)
     values (1, $1, $2, true, 4, $3)
     on conflict (id) do nothing`,
    [
      "Le Comptoir des Halles",
      "https://search.google.com/local/writereview?placeid=ChIJD7fiBh9u5kcRYJSMaMOCCwQ",
      DEMO_QR_TOKEN,
    ],
  );

  const existing = await query<{ count: string }>("select count(*)::text as count from customers");
  if (Number(existing[0]?.count ?? 0) > 0) {
    await alignLegacyDemoSeed(query);
    return;
  }

  const today = new Date();
  const birthdayMonth = String(today.getMonth() + 1).padStart(2, "0");
  const birthdayDay = String(today.getDate()).padStart(2, "0");

  const customers = [
    {
      firstName: "Camille",
      lastName: "Martin",
      dateOfBirth: "1994-03-18",
      phone: "+33618452031",
      stamps: 3,
      totalVisits: 3,
      rewardsAvailable: 0,
      rewardsRedeemed: 0,
      hasLeftGoogleReview: false,
      cardToken: "carte-camille-martin",
    },
    {
      firstName: "Lucas",
      lastName: "Bernard",
      dateOfBirth: "1988-07-02",
      phone: "+33677219408",
      stamps: 9,
      totalVisits: 19,
      rewardsAvailable: 0,
      rewardsRedeemed: 1,
      hasLeftGoogleReview: true,
      cardToken: "carte-lucas-bernard",
    },
    {
      firstName: "Inès",
      lastName: "Dubois",
      dateOfBirth: "1991-11-25",
      phone: "+33645117820",
      stamps: 10,
      totalVisits: 10,
      rewardsAvailable: 1,
      rewardsRedeemed: 0,
      hasLeftGoogleReview: true,
      cardToken: "carte-ines-dubois",
    },
    {
      firstName: "Hugo",
      lastName: "Petit",
      dateOfBirth: "1985-01-14",
      phone: "+33620993417",
      stamps: 6,
      totalVisits: 6,
      rewardsAvailable: 0,
      rewardsRedeemed: 0,
      hasLeftGoogleReview: false,
      cardToken: "carte-hugo-petit",
    },
    {
      firstName: "Léa",
      lastName: "Moreau",
      dateOfBirth: `1996-${birthdayMonth}-${birthdayDay}`,
      phone: "+33688330145",
      stamps: 4,
      totalVisits: 4,
      rewardsAvailable: 0,
      rewardsRedeemed: 0,
      hasLeftGoogleReview: true,
      cardToken: "carte-lea-moreau",
    },
    {
      firstName: "Noah",
      lastName: "Laurent",
      dateOfBirth: "1999-05-30",
      phone: "+33614776209",
      stamps: 1,
      totalVisits: 11,
      rewardsAvailable: 0,
      rewardsRedeemed: 1,
      hasLeftGoogleReview: true,
      cardToken: "carte-noah-laurent",
    },
  ];

  const ids: Record<string, string> = {};
  for (const customer of customers) {
    const id = newId();
    ids[customer.cardToken] = id;
    await query(
      `insert into customers (
        id, first_name, last_name, date_of_birth, phone, stamps, total_visits,
        rewards_available, rewards_redeemed, has_left_google_review, last_scan_at, card_token,
        wallet_enrolled, wallet_apple, wallet_google
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() - interval '2 days', $11, true, true, true)`,
      [
        id,
        customer.firstName,
        customer.lastName,
        customer.dateOfBirth,
        customer.phone,
        customer.stamps,
        customer.totalVisits,
        customer.rewardsAvailable,
        customer.rewardsRedeemed,
        customer.hasLeftGoogleReview,
        customer.cardToken,
      ],
    );
    await query(
      `insert into wallet_passes (customer_id, serial_number, authentication_token)
       values ($1, $2, $3)
       on conflict (customer_id) do nothing`,
      [id, customer.cardToken, newId()],
    );
  }

  await query(
    `insert into rewards (id, customer_id, code, status, created_at)
     values ($1, $2, $3, 'available', now() - interval '5 days')`,
    [newId(), ids["carte-ines-dubois"], "REPAS-INES-1500"],
  );
  await query(
    `insert into rewards (id, customer_id, code, status, created_at, redeemed_at)
     values ($1, $2, $3, 'redeemed', now() - interval '20 days', now() - interval '12 days')`,
    [newId(), ids["carte-lucas-bernard"], "REPAS-LUCA-8841"],
  );
  await query(
    `insert into rewards (id, customer_id, code, status, created_at, redeemed_at)
     values ($1, $2, $3, 'redeemed', now() - interval '40 days', now() - interval '33 days')`,
    [newId(), ids["carte-noah-laurent"], "REPAS-NOAH-2290"],
  );

  await query(
    `insert into offers (
      id, title, description, benefit_code, expires_at, message_template, audience_type, audience_min_stamps
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      newId(),
      "Menu du marché à -20 %",
      "Une remise sur le menu du marché, valable le midi en semaine.",
      "MARCHE20",
      "2026-12-31",
      "Bonjour {prenom}, {offre} vous attend au Comptoir des Halles. Vous avez {tampons} tampon(s). Code : MARCHE20.",
      "all",
      null,
    ],
  );
  await query(
    `insert into offers (
      id, title, description, benefit_code, expires_at, message_template, audience_type, audience_min_stamps
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      newId(),
      "Soirée Match",
      "Offre du soir de match, envoyée en notification Wallet.",
      "MATCH-BOISSON",
      "2026-12-31",
      "Soirée Match : 1 boisson offerte ce soir !",
      "all",
      null,
    ],
  );
  await query(
    `insert into offers (
      id, title, description, benefit_code, expires_at, message_template, audience_type, audience_min_stamps
    ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      newId(),
      "Dessert d'anniversaire offert",
      "Un dessert maison offert pendant le mois d'anniversaire.",
      "ANNIV-DESSERT",
      "2026-12-31",
      "Joyeux anniversaire {prenom} ! {offre} : présentez le code ANNIV-DESSERT lors de votre prochaine visite.",
      "birthdays",
      null,
    ],
  );
}

async function alignLegacyDemoSeed(query: QueryFn): Promise<void> {
  const rows = await query<{
    id: string;
    stamps: number;
    total_visits: number;
    rewards_available: number;
  }>(
    `select id, stamps, total_visits, rewards_available
     from customers where card_token = $1`,
    ["carte-ines-dubois"],
  );
  const ines = rows[0];
  if (ines && Number(ines.stamps) === 2 && Number(ines.total_visits) === 12 && Number(ines.rewards_available) === 1) {
    await query(
      `update customers
       set stamps = 10,
           total_visits = 10,
           pending_eleventh_visit = false
       where id = $1`,
      [ines.id],
    );
  }

  await query(
    `update customers
     set wallet_enrolled = true, wallet_apple = true, wallet_google = true
     where card_token in (
       'carte-camille-martin', 'carte-lucas-bernard', 'carte-ines-dubois',
       'carte-hugo-petit', 'carte-lea-moreau', 'carte-noah-laurent'
     )`,
  );
  await query(
    `insert into wallet_passes (customer_id, serial_number, authentication_token)
     select id, card_token, md5(card_token)
     from customers
     where card_token in (
       'carte-camille-martin', 'carte-lucas-bernard', 'carte-ines-dubois',
       'carte-hugo-petit', 'carte-lea-moreau', 'carte-noah-laurent'
     )
     on conflict (customer_id) do nothing`,
  );

  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  const birthday = await query<{ count: string }>(
    `select count(*)::text as count from customers
     where to_char(date_of_birth, 'MM-DD') = $1`,
    [`${month}-${day}`],
  );
  if (Number(birthday[0]?.count ?? 0) === 0) {
    await query(
      `update customers set date_of_birth = $1 where card_token = 'carte-lea-moreau'`,
      [`1996-${month}-${day}`],
    );
  }

  const matchOffer = await query<{ count: string }>(
    `select count(*)::text as count from offers where benefit_code = 'MATCH-BOISSON'`,
  );
  if (Number(matchOffer[0]?.count ?? 0) === 0) {
    await query(
      `insert into offers (
        id, title, description, benefit_code, expires_at, message_template, audience_type, audience_min_stamps
      ) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        newId(),
        "Soirée Match",
        "Offre du soir de match, envoyée en notification Wallet.",
        "MATCH-BOISSON",
        "2026-12-31",
        "Soirée Match : 1 boisson offerte ce soir !",
        "all",
        null,
      ],
    );
  }
}
