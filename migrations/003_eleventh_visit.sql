alter table customers add column if not exists pending_eleventh_visit boolean not null default false;
alter table customers add column if not exists last_scan_key text;
