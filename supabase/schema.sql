-- VetASAP: run once in your Supabase project (SQL Editor > New query > Run).
-- One row per user holding their followed journals, favorites, interests and alert rules.

create table if not exists public.user_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_state enable row level security;

-- Each signed-in user can read and write only their own row.
drop policy if exists "own state: select" on public.user_state;
create policy "own state: select" on public.user_state
  for select using (auth.uid() = user_id);

drop policy if exists "own state: insert" on public.user_state;
create policy "own state: insert" on public.user_state
  for insert with check (auth.uid() = user_id);

drop policy if exists "own state: update" on public.user_state;
create policy "own state: update" on public.user_state
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "own state: delete" on public.user_state;
create policy "own state: delete" on public.user_state
  for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- E-mail digests: which papers each user was already sent.
-- Only the scheduled job (service role key) reads or writes this table:
-- row level security is on and there are deliberately no policies.
-- ---------------------------------------------------------------------------
create table if not exists public.digest_log (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  last_sent  timestamptz,
  sent_ids   text[] not null default '{}'
);

alter table public.digest_log enable row level security;

-- ---------------------------------------------------------------------------
-- Delete account: lets a signed-in user permanently delete themselves.
-- Their user_state row goes too (on delete cascade). Called from the app with
-- supabase.rpc('delete_my_account').
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from public.digest_log where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
