-- Outfit calendar: a saved Look planned on a calendar day.
-- planned_date is a plain date on purpose; a plan belongs to a day, not an instant.

begin;

-- CHECK constraints cannot contain subqueries, so the per-tag bound lives in a function.
create or replace function public.planned_outfit_tags_valid(tags text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(tags) <= 20
    and not exists (
      select 1 from unnest(tags) as tag
      where tag is null or char_length(tag) not between 1 and 40
    );
$$;

create table if not exists public.planned_outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  look_id uuid not null,
  planned_date date not null check (planned_date between date '2000-01-01' and date '2100-12-31'),
  occasion text check (char_length(occasion) between 1 and 80),
  notes text check (char_length(notes) between 1 and 1000),
  location_label text check (char_length(location_label) between 1 and 160),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  packing_tags text[] not null default '{}' check (public.planned_outfit_tags_valid(packing_tags)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planned_outfits_look_fk foreign key (look_id, user_id)
    references public.saved_looks(id, user_id) on delete cascade,
  constraint planned_outfits_look_date_key unique (user_id, look_id, planned_date),
  constraint planned_outfits_coordinates_check check (
    num_nonnulls(latitude, longitude) = 0
    or (num_nonnulls(latitude, longitude) = 2 and location_label is not null)
  )
);

create index if not exists planned_outfits_user_date_idx
  on public.planned_outfits (user_id, planned_date);

drop trigger if exists planned_outfits_set_updated_at on public.planned_outfits;
create trigger planned_outfits_set_updated_at
before update on public.planned_outfits
for each row execute function public.set_updated_at();

alter table public.planned_outfits enable row level security;

create policy "planned_outfits_select_own"
on public.planned_outfits for select to authenticated
using ((select auth.uid()) = user_id);

create policy "planned_outfits_insert_own"
on public.planned_outfits for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "planned_outfits_update_own"
on public.planned_outfits for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "planned_outfits_delete_own"
on public.planned_outfits for delete to authenticated
using ((select auth.uid()) = user_id);

-- Supabase default privileges grant every new object to anon as well.
revoke all on table public.planned_outfits from public, anon, authenticated;
grant select, insert, update, delete on table public.planned_outfits to authenticated;
grant all on table public.planned_outfits to service_role;

revoke all on function public.planned_outfit_tags_valid(text[]) from public, anon;
grant execute on function public.planned_outfit_tags_valid(text[]) to authenticated, service_role;

commit;
