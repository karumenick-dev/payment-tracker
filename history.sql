-- Change history: records every payment added, edited or deleted.
-- Run once in the Supabase SQL Editor, after setup.sql or migration.sql.
begin;

create table public.payment_history (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  payment_id uuid not null,
  action     text not null check (action in ('added', 'edited', 'deleted')),
  changed_at timestamptz not null default now(),
  old_data   jsonb,
  new_data   jsonb
);
create index payment_history_user_idx on public.payment_history (user_id, id desc);

-- People can read their own history, but never add, change or remove entries.
alter table public.payment_history enable row level security;
revoke all on public.payment_history from anon, authenticated;
grant select on public.payment_history to authenticated;

create policy "Read own history"
on public.payment_history for select
to authenticated
using ((select auth.uid()) = user_id);

-- The database itself writes the history, however a payment is changed.
create function public.record_payment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.payment_history (user_id, payment_id, action, new_data)
    values (new.user_id, new.id, 'added', to_jsonb(new));
  elsif tg_op = 'UPDATE' then
    if new is distinct from old then
      insert into public.payment_history (user_id, payment_id, action, old_data, new_data)
      values (new.user_id, old.id, 'edited', to_jsonb(old), to_jsonb(new));
    end if;
  elsif exists (select 1 from auth.users where id = old.user_id) then
    -- Skipped when the whole account is being deleted.
    insert into public.payment_history (user_id, payment_id, action, old_data)
    values (old.user_id, old.id, 'deleted', to_jsonb(old));
  end if;
  return null;
end;
$$;
revoke all on function public.record_payment_change() from public, anon, authenticated;

create trigger payments_history
after insert or update or delete on public.payments
for each row execute function public.record_payment_change();

commit;