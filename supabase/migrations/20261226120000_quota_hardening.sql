-- TheLook: quota hardening
--
-- Fixes four problems in 20261023000000_quota.sql:
--   1. The SECURITY DEFINER functions were executable by anon/authenticated.
--   2. Counters were read, then incremented, with no lock (limits could be raced).
--   3. A failed job permanently blocked its look via unique (user_id, fingerprint).
--   4. A job whose server died stayed in flight, and held its quota, forever.
--
-- Locking: every function takes the single render_settings row FOR UPDATE first.
-- One global lock is enough because the transactions are short and never span the
-- YouCam call, and one fixed first lock rules out deadlocks on the counter rows.

begin;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

-- What was reserved, so refunds and units reach the day and IP that were charged.
-- NULL means the job was inserted without a reservation, so nothing is refunded.
alter table public.render_jobs
  add column if not exists reserved_on date,
  add column if not exists ip_hash text check (ip_hash is null or ip_hash ~ '^[0-9a-f]{64}$');

-- Failed attempts stay as history. Only one live or completed job may exist per
-- look. A retry gets a new id, so a late worker cannot settle someone else's try.
alter table public.render_jobs
  drop constraint if exists render_jobs_user_id_fingerprint_key;
create unique index if not exists render_jobs_live_fingerprint_idx
  on public.render_jobs (user_id, fingerprint)
  where status <> 'failed';

-- ---------------------------------------------------------------------------
-- settle_failed_render_job: shared by fail_render_job and stale-job expiry.
-- The caller must hold the render_settings lock.
-- ---------------------------------------------------------------------------

create or replace function public.settle_failed_render_job(
  p_job_id        uuid,
  p_error_code    text,
  p_error_message text,
  p_units         integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.render_jobs%rowtype;
  v_day date;
begin
  -- The status filter makes this idempotent: a job is refunded at most once.
  update public.render_jobs
    set status        = 'failed',
        youcam_units  = p_units,
        error_code    = p_error_code,
        error_message = p_error_message
    where id = p_job_id
      and status not in ('completed', 'failed')
    returning * into v_job;
  if not found then
    return false;
  end if;

  if v_job.reserved_on is not null then
    update public.daily_user_usage
      set try_on_count = greatest(0, try_on_count - 1),
          youcam_units = youcam_units + p_units,
          updated_at   = now()
      where day = v_job.reserved_on and user_id = v_job.user_id;
    update public.daily_ip_usage
      set try_on_count = greatest(0, try_on_count - 1),
          youcam_units = youcam_units + p_units,
          updated_at   = now()
      where day = v_job.reserved_on and ip_hash = v_job.ip_hash;
    update public.global_usage
      set try_on_count = greatest(0, try_on_count - 1),
          updated_at   = now()
      where day = v_job.reserved_on;
  end if;

  -- Units are spent even when the render fails, so they always reach the budget.
  if p_units > 0 then
    v_day := coalesce(v_job.reserved_on, (now() at time zone 'utc')::date);
    insert into public.global_usage (day, try_on_count, youcam_units)
    values (v_day, 0, p_units)
    on conflict (day) do update
      set youcam_units = public.global_usage.youcam_units + p_units,
          updated_at   = now();
  end if;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- expire_stale_render_jobs: fail and refund jobs whose worker is gone.
-- Runs inside every reservation; can also be called from a scheduler.
-- Units a dead worker spent are unknown and are not counted.
-- ---------------------------------------------------------------------------

create or replace function public.expire_stale_render_jobs(
  -- Must stay above the longest try-on request (maxDuration = 300 s).
  p_max_age interval default interval '10 minutes'
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id  uuid;
  v_expired integer := 0;
begin
  perform 1 from public.render_settings where id = true for update;

  for v_job_id in
    select id from public.render_jobs
    where status in ('queued', 'uploading', 'rendering_upper', 'rendering_lower', 'saving')
      and updated_at < now() - p_max_age
    order by created_at
    limit 100
  loop
    if public.settle_failed_render_job(v_job_id, 'stale', 'Render did not finish in time.', 0) then
      v_expired := v_expired + 1;
    end if;
  end loop;

  return v_expired;
end;
$$;

-- ---------------------------------------------------------------------------
-- reserve_render_quota: same signature and result shape as before.
-- Reason codes: disabled | global_budget | user_limit | in_flight | cached
-- ---------------------------------------------------------------------------

create or replace function public.reserve_render_quota(
  p_user_id     uuid,
  p_fingerprint text,
  p_ip_hash     text,
  p_avatar_id   uuid,
  p_items       jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Failures are refunded, so failures that cost units need their own ceiling.
  c_max_billed_failures constant integer := 3;
  v_settings      public.render_settings%rowtype;
  v_today         date := (now() at time zone 'utc')::date;
  v_global_today  integer;
  v_global_total  bigint;
  v_user_today    integer;
  v_failures      integer;
  v_existing      public.render_jobs%rowtype;
  v_job_id        uuid := gen_random_uuid();
begin
  select * into v_settings from public.render_settings where id = true for update;

  perform public.expire_stale_render_jobs();

  -- Completed and in-flight looks cost nothing, so they are answered before limits.
  select * into v_existing
    from public.render_jobs
    where user_id = p_user_id
      and fingerprint = p_fingerprint
      and status <> 'failed';
  if found then
    if v_existing.status = 'completed' then
      return jsonb_build_object('ok', false, 'reason', 'cached', 'cached_path', v_existing.result_path);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'in_flight');
  end if;

  -- A missing settings row counts as disabled, not as unlimited.
  if v_settings.real_tryon_enabled is not true then
    return jsonb_build_object('ok', false, 'reason', 'disabled');
  end if;

  v_global_today := coalesce(
    (select try_on_count from public.global_usage where day = v_today), 0);
  v_global_total := coalesce(
    (select sum(youcam_units) from public.global_usage), 0);
  if v_global_today >= v_settings.global_daily_tryon_limit
    or v_global_total >= v_settings.global_total_unit_limit then
    return jsonb_build_object('ok', false, 'reason', 'global_budget');
  end if;

  v_user_today := coalesce(
    (select try_on_count from public.daily_user_usage
      where day = v_today and user_id = p_user_id), 0);
  select count(*) into v_failures
    from public.render_jobs
    where user_id = p_user_id
      and reserved_on = v_today
      and status = 'failed'
      and youcam_units > 0;
  if v_user_today >= v_settings.user_daily_tryon_limit
    or v_failures >= c_max_billed_failures then
    return jsonb_build_object('ok', false, 'reason', 'user_limit',
      'remaining', 0,
      'reset_utc', (v_today + interval '1 day')::text);
  end if;

  insert into public.render_jobs
    (id, user_id, avatar_id, fingerprint, status, selected_items, reserved_on, ip_hash)
  values
    (v_job_id, p_user_id, p_avatar_id, p_fingerprint, 'queued', p_items, v_today, p_ip_hash);

  insert into public.daily_user_usage (day, user_id, try_on_count)
  values (v_today, p_user_id, 1)
  on conflict (day, user_id) do update
    set try_on_count = public.daily_user_usage.try_on_count + 1,
        updated_at   = now();

  insert into public.daily_ip_usage (day, ip_hash, try_on_count)
  values (v_today, p_ip_hash, 1)
  on conflict (day, ip_hash) do update
    set try_on_count = public.daily_ip_usage.try_on_count + 1,
        updated_at   = now();

  insert into public.global_usage (day, try_on_count)
  values (v_today, 1)
  on conflict (day) do update
    set try_on_count = public.global_usage.try_on_count + 1,
        updated_at   = now();

  return jsonb_build_object(
    'ok',        true,
    'job_id',    v_job_id,
    'remaining', v_settings.user_daily_tryon_limit - v_user_today - 1
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- complete_render_job: raises unless the job is still in flight, so a worker
-- that lost its job to expiry cannot overwrite the outcome.
-- ---------------------------------------------------------------------------

create or replace function public.complete_render_job(
  p_job_id      uuid,
  p_result_path text,
  p_units       integer default 1
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.render_jobs%rowtype;
begin
  perform 1 from public.render_settings where id = true for update;

  update public.render_jobs
    set status       = 'completed',
        result_path  = p_result_path,
        youcam_units = p_units,
        completed_at = now()
    where id = p_job_id
      and status not in ('completed', 'failed')
    returning * into v_job;
  if not found then
    raise exception 'render job % is not in flight', p_job_id;
  end if;

  update public.daily_user_usage
    set youcam_units = youcam_units + p_units, updated_at = now()
    where day = v_job.reserved_on and user_id = v_job.user_id;
  update public.daily_ip_usage
    set youcam_units = youcam_units + p_units, updated_at = now()
    where day = v_job.reserved_on and ip_hash = v_job.ip_hash;

  insert into public.global_usage (day, try_on_count, youcam_units)
  values (coalesce(v_job.reserved_on, (now() at time zone 'utc')::date), 0, p_units)
  on conflict (day) do update
    set youcam_units = public.global_usage.youcam_units + p_units,
        updated_at   = now();
end;
$$;

-- ---------------------------------------------------------------------------
-- fail_render_job: gains p_units. Dropped first because a second overload would
-- make existing three-argument calls ambiguous.
-- ---------------------------------------------------------------------------

drop function if exists public.fail_render_job(uuid, text, text);

create or replace function public.fail_render_job(
  p_job_id        uuid,
  p_error_code    text default 'unknown',
  p_error_message text default null,
  p_units         integer default 0
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.render_settings where id = true for update;
  perform public.settle_failed_render_job(p_job_id, p_error_code, p_error_message, p_units);
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: server only. Postgres grants EXECUTE to PUBLIC by default, and
-- Supabase also grants it to anon and authenticated by name.
-- ---------------------------------------------------------------------------

revoke all on function public.reserve_render_quota(uuid, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.complete_render_job(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.fail_render_job(uuid, text, text, integer) from public, anon, authenticated;
revoke all on function public.expire_stale_render_jobs(interval) from public, anon, authenticated;
revoke all on function public.settle_failed_render_job(uuid, text, text, integer) from public, anon, authenticated, service_role;

grant execute on function public.reserve_render_quota(uuid, text, text, uuid, jsonb) to service_role;
grant execute on function public.complete_render_job(uuid, text, integer) to service_role;
grant execute on function public.fail_render_job(uuid, text, text, integer) to service_role;
grant execute on function public.expire_stale_render_jobs(interval) to service_role;

commit;
