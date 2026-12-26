-- Public read-only links for Manual Outfits.
-- Owners may read their share status, but every write goes through the server:
-- image_path addresses a service-only bucket, so a client that could set it
-- could publish an object it does not own.

begin;

create table if not exists public.look_shares (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  look_id uuid not null,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  image_path text not null check (image_path ~ ('^' || user_id::text || '/[0-9a-f-]{36}\.webp$')),
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (look_id, user_id) references public.saved_looks(id, user_id) on delete cascade
);

create unique index if not exists look_shares_one_active_idx
  on public.look_shares (look_id)
  where revoked_at is null;
create index if not exists look_shares_look_idx
  on public.look_shares (look_id, user_id);
create index if not exists look_shares_user_idx
  on public.look_shares (user_id);

drop trigger if exists look_shares_set_updated_at on public.look_shares;
create trigger look_shares_set_updated_at
before update on public.look_shares
for each row execute function public.set_updated_at();

alter table public.look_shares enable row level security;

create policy "look_shares_select_own"
on public.look_shares for select to authenticated
using ((select auth.uid()) = user_id);

revoke all on table public.look_shares from public, anon, authenticated;
grant select (id, user_id, look_id, expires_at, revoked_at, created_at, updated_at)
  on public.look_shares to authenticated;
grant select, insert, update, delete on table public.look_shares to service_role;

-- One row per hashed IP: the current minute and its request count.
create table if not exists public.share_rate_limits (
  ip_hash text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits integer not null check (hits > 0)
);

create index if not exists share_rate_limits_window_idx
  on public.share_rate_limits (window_start);

alter table public.share_rate_limits enable row level security;
revoke all on table public.share_rate_limits from public, anon, authenticated;

-- Counts one request and returns whether it is within p_limit for this minute.
create or replace function public.hit_share_rate_limit(p_ip_hash text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := date_trunc('minute', clock_timestamp());
  v_hits integer;
begin
  insert into public.share_rate_limits as current (ip_hash, window_start, hits)
  values (p_ip_hash, v_window, 1)
  on conflict (ip_hash) do update
  set hits = case when current.window_start < excluded.window_start then 1 else current.hits + 1 end,
      window_start = greatest(current.window_start, excluded.window_start)
  returning hits into v_hits;

  -- skip locked: concurrent visitors must not wait on, or deadlock over, cleanup.
  delete from public.share_rate_limits
  where ip_hash in (
    select stale.ip_hash
    from public.share_rate_limits stale
    where stale.window_start < v_window - interval '5 minutes'
    limit 100
    for update skip locked
  );

  return v_hits <= p_limit;
end;
$$;

revoke all on function public.hit_share_rate_limit(text, integer) from public, anon, authenticated;
grant execute on function public.hit_share_rate_limit(text, integer) to service_role;

commit;
