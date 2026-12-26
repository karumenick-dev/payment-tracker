-- For a NEW project. Run once in the Supabase SQL Editor.
-- Every account gets its own private payments.

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  paid_on     date not null default current_date,
  direction   text not null check (direction in ('in', 'out')),
  party       text not null check (length(trim(party)) > 0),
  description text not null default '',
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now()
);
create index payments_user_id_idx on public.payments (user_id);

alter table public.payments enable row level security;
revoke all on public.payments from anon;
grant select, insert, update, delete on public.payments to authenticated;

create policy "Own records only"
on public.payments for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Lets a signed-in person delete their own account (their payments go with it).
create function public.delete_own_account()
returns void
language sql
security definer
set search_path = ''
as $$ delete from auth.users where id = auth.uid(); $$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
