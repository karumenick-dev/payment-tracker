-- Run once in the Supabase SQL Editor, AFTER creating your admin user.
-- Replace YOUR-ADMIN-USER-ID (Authentication > Users > your user's UID).

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  paid_on     date not null default current_date,
  direction   text not null check (direction in ('in', 'out')),
  party       text not null check (length(trim(party)) > 0),
  description text not null default '',
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now()
);

alter table public.payments enable row level security;

revoke all on public.payments from anon;
grant select, insert, update, delete on public.payments to authenticated;

-- One rule covers viewing, adding, editing and deleting.
create policy "Admin only"
on public.payments for all
to authenticated
using (auth.uid() = 'YOUR-ADMIN-USER-ID')
with check (auth.uid() = 'YOUR-ADMIN-USER-ID');
