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

-- Why she wants a stock and what would prove it wrong (no amounts). basis = the quarter it was written on.
create table if not exists public.sa_notes (
  ticker text primary key,
  why text not null,
  wrong_if text,
  price numeric,
  basis text,
  status text not null default 'open' check (status in ('open','still','broken')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.sa_notes enable row level security;
