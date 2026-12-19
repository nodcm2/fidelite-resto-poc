alter table restaurant_settings add column if not exists birthday_offer_enabled boolean not null default true;
alter table restaurant_settings add column if not exists birthday_message text not null default 'Joyeux anniversaire {prenom} ! Une pizza gratuite vous attend aujourd''hui au restaurant.';

alter table customers add column if not exists wallet_enrolled boolean not null default false;
alter table customers add column if not exists wallet_apple boolean not null default false;
alter table customers add column if not exists wallet_google boolean not null default false;
alter table customers add column if not exists birthday_notified_year integer;

alter table campaign_deliveries drop constraint if exists campaign_deliveries_channel_check;
alter table campaign_deliveries add constraint campaign_deliveries_channel_check
  check (channel in ('whatsapp', 'sms', 'simulated', 'wallet'));

create table if not exists wallet_notifications (
  id text primary key,
  customer_id text not null references customers(id),
  offer_id text references offers(id),
  kind text not null check (kind in ('offer', 'birthday', 'stamp')),
  title text not null,
  body text not null,
  status text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create table if not exists wallet_passes (
  customer_id text primary key references customers(id),
  serial_number text not null unique,
  authentication_token text not null,
  updated_at timestamptz not null default now()
);

create table if not exists wallet_devices (
  id text primary key,
  device_library_id text not null,
  push_token text not null,
  customer_id text not null references customers(id),
  pass_type_id text not null,
  serial_number text not null,
  updated_at timestamptz not null default now(),
  unique (device_library_id, pass_type_id, serial_number)
);

create table if not exists birthday_dispatches (
  id text primary key,
  customer_id text not null references customers(id),
  year integer not null,
  notification_id text not null references wallet_notifications(id),
  created_at timestamptz not null default now(),
  unique (customer_id, year)
);

create index if not exists wallet_notifications_customer_idx on wallet_notifications (customer_id, created_at desc);
create index if not exists wallet_devices_customer_idx on wallet_devices (customer_id);
