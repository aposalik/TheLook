-- Durable, append-only preference signals for Outfit Studio and Looks.
-- These signals may rerank physically valid candidates, but never bypass the
-- deterministic compatibility validator.

begin;

create table if not exists public.outfit_learning_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (
    event_type in ('manual_saved', 'warning_accepted', 'worn', 'not_my_style', 'deleted_early')
  ),
  item_ids text[] not null check (
    cardinality(item_ids) between 1 and 12
    and array_position(item_ids, null) is null
  ),
  roles text[] not null check (
    cardinality(roles) between 1 and 12
    and cardinality(roles) = cardinality(item_ids)
    and array_position(roles, null) is null
  ),
  hard_valid boolean not null,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index if not exists outfit_learning_events_user_created_idx
  on public.outfit_learning_events (user_id, created_at desc);

alter table public.outfit_learning_events enable row level security;

drop policy if exists "outfit_learning_events_select_own" on public.outfit_learning_events;
create policy "outfit_learning_events_select_own"
on public.outfit_learning_events for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "outfit_learning_events_insert_own" on public.outfit_learning_events;
create policy "outfit_learning_events_insert_own"
on public.outfit_learning_events for insert to authenticated
with check ((select auth.uid()) = user_id);

-- Events are intentionally immutable from the browser. Corrections are new
-- events, preserving an auditable learning history.

commit;
