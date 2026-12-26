-- For an EXISTING project (created with the admin-only setup). Run once in the SQL Editor.
-- It gives every account its own private payments. Your current payments stay yours.
begin;

alter table public.payments
  add column user_id uuid references auth.users (id) on delete cascade;

-- Everything recorded so far belongs to the original admin account.
update public.payments set user_id = 'b794f8fc-5f8e-4fbf-ba96-64ed1ce4c5af';

alter table public.payments
  alter column user_id set default auth.uid(),
  alter column user_id set not null;

create index payments_user_id_idx on public.payments (user_id);

drop policy "Admin only" on public.payments;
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

commit;