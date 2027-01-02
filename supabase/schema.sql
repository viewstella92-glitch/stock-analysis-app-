-- Tables are prefixed sa_ so they can share a Supabase project with other apps.
-- Tables for the stock analysis app. RLS is on with no policies:
-- only the server (using the secret key) can read or write.

create table if not exists public.sa_stocks (
  ticker text primary key,
  name text,
  analysis jsonb,            -- your own write-up (optional)
  auto jsonb,                -- automatic analysis, recomputed from live data
  auto_at timestamptz,
  sort int default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists public.sa_alerts (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  zone_low numeric not null,
  zone_high numeric not null,
  zone_label text,
  notify_support numeric,
  notify_target numeric,
  channels text[] not null default '{app,push}',
  frequency text not null default 'every' check (frequency in ('once', 'every')),
  zone_mode text not null default 'fixed' check (zone_mode in ('fixed', 'auto')),
  active boolean not null default true,
  state jsonb not null default '{}',
  last_price numeric,
  last_checked_at timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.sa_alert_events (
  id uuid primary key default gen_random_uuid(),
  alert_id uuid references public.sa_alerts(id) on delete set null,
  ticker text not null,
  kind text not null,
  price numeric,
  message text,
  channels text[],
  created_at timestamptz default now()
);

create table if not exists public.sa_push_subscriptions (
  endpoint text primary key,
  keys jsonb not null,
  user_agent text,
  created_at timestamptz default now()
);

create index if not exists sa_alerts_active_idx on public.sa_alerts (active);
create index if not exists sa_alert_events_created_idx on public.sa_alert_events (created_at desc);

alter table public.sa_stocks enable row level security;
alter table public.sa_alerts enable row level security;
alter table public.sa_alert_events enable row level security;
alter table public.sa_push_subscriptions enable row level security;

-- One price per stock per trading day, saved when the home page loads (weekly recap compares against it).
create table if not exists public.sa_price_snapshots (
  ticker text not null,
  day date not null,
  price numeric not null,
  verdict text,
  created_at timestamptz default now(),
  primary key (ticker, day)
);
alter table public.sa_price_snapshots enable row level security;

-- Plain-Thai explanation of each company, written from its latest SEC filing (see lib/company.js).
create table if not exists public.sa_company (
  ticker text primary key,
  data jsonb,
  filing text,
  checked_at timestamptz not null default now()
);
alter table public.sa_company enable row level security;

-- One list per month (top fifth by 12-month momentum). Locked: after publishing, only the explanations (info) can be corrected.
create table if not exists public.sa_picks (
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  day date not null,
  picks jsonb not null,
  universe jsonb not null,
  info jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.sa_picks enable row level security;
create or replace function public.sa_picks_locked() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.month, new.day, new.picks, new.universe, new.created_at) is not distinct from (old.month, old.day, old.picks, old.universe, old.created_at) then
    return new;
  end if;
  raise exception 'monthly picks are locked once published';
end $$;
revoke all on function public.sa_picks_locked() from public, anon, authenticated;
drop trigger if exists sa_picks_locked on public.sa_picks;
create trigger sa_picks_locked before update or delete on public.sa_picks for each row execute function public.sa_picks_locked();

-- What the current rules said and when (see lib/signals.js). One row per signal; the accuracy page measures them later.
create table if not exists public.sa_signals (
  id uuid primary key default gen_random_uuid(),
  ticker text not null,
  kind text not null check (kind in ('buy', 'add', 'target', 'exit')),
  day date not null,
  price numeric not null,
  info jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (ticker, kind, day)
);
alter table public.sa_signals enable row level security;

-- What the market fears and the company's own targets, read by the app from the last two earnings releases (see lib/outlook.js).
create table if not exists public.sa_outlook (
  ticker text primary key,
  data jsonb,
  release text,
  checked_at timestamptz not null default now()
);
alter table public.sa_outlook enable row level security;
