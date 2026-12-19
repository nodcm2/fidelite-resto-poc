create table if not exists restaurant_settings (
  id integer primary key check (id = 1),
  restaurant_name text not null,
  google_review_url text not null,
  demo_mode boolean not null default true,
  cooldown_hours integer not null default 4,
  qr_token text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists customers (
  id text primary key,
  first_name text not null,
  last_name text not null,
  date_of_birth date not null,
  phone text not null unique,
  stamps integer not null default 0,
  total_visits integer not null default 0,
  rewards_available integer not null default 0,
  rewards_redeemed integer not null default 0,
  has_left_google_review boolean not null default false,
  last_scan_at timestamptz,
  card_token text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists rewards (
  id text primary key,
  customer_id text not null references customers(id),
  code text not null unique,
  status text not null check (status in ('available', 'redeemed')),
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create table if not exists offers (
  id text primary key,
  title text not null,
  description text not null,
  benefit_code text not null,
  expires_at date,
  message_template text not null,
  audience_type text not null,
  audience_min_stamps integer,
  selected_customer_ids text,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id text primary key,
  offer_id text not null references offers(id),
  mode text not null,
  audience_type text not null,
  recipient_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists campaign_deliveries (
  id text primary key,
  campaign_id text references campaigns(id),
  offer_id text not null references offers(id),
  customer_id text not null references customers(id),
  channel text not null check (channel in ('whatsapp', 'sms', 'simulated')),
  status text not null,
  message_body text not null,
  sent_at timestamptz not null default now()
);

create index if not exists customers_phone_idx on customers (phone);
create index if not exists customers_card_token_idx on customers (card_token);
create index if not exists rewards_customer_idx on rewards (customer_id);
create index if not exists deliveries_offer_idx on campaign_deliveries (offer_id);
