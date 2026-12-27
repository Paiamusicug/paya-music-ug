-- Paya internal earnings wallet.
-- This records real, verified income only. A download counter is NOT money.
-- No payment provider, download fee, advert, or payout is activated by this migration.

create table if not exists public.paya_earnings_ledger (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in (
    'download_fee', 'listener_tip', 'supporter_subscription',
    'direct_sponsorship', 'ad_network', 'manual_adjustment', 'reversal'
  )),
  source_reference text,
  song_id bigint references public.songs(id) on delete set null,
  user_id uuid references public.users(id) on delete set null,
  amount_minor bigint not null check (amount_minor <> 0),
  currency char(3) not null default 'UGX',
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'reversed')),
  description text,
  occurred_at timestamptz not null default now(),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references public.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists paya_earnings_ledger_created_idx
  on public.paya_earnings_ledger (created_at desc);
create index if not exists paya_earnings_ledger_status_currency_idx
  on public.paya_earnings_ledger (status, currency);
create index if not exists paya_earnings_ledger_source_idx
  on public.paya_earnings_ledger (source, occurred_at desc);
create unique index if not exists paya_earnings_ledger_source_reference_unique
  on public.paya_earnings_ledger (source, source_reference)
  where source_reference is not null;

alter table public.paya_earnings_ledger enable row level security;
revoke all on public.paya_earnings_ledger from anon, authenticated;
grant all on public.paya_earnings_ledger to service_role;

comment on table public.paya_earnings_ledger is
  'Paya internal owner earnings ledger. Only trusted server-side service role may write. Balances are derived from confirmed entries; no bank payout is required.';
comment on column public.paya_earnings_ledger.amount_minor is
  'Amount in the currency minor unit (for UGX/KES use whole shillings); positive income, negative reversal/adjustment.';
