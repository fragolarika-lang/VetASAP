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
