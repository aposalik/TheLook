begin;

select plan(37);

-- Fixed identities and limits so the counts below are exact. Rolled back at the end.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_anonymous
)
values
  ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'quota-a@example.test', '', now(), now(), now(), '{}', '{}', false),
  ('00000000-0000-0000-0000-0000000000a2', 'authenticated', 'authenticated', 'quota-b@example.test', '', now(), now(), now(), '{}', '{}', false);
insert into public.avatars (id, user_id, storage_path)
values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1/00000000-0000-0000-0000-0000000000b1.jpg'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2/00000000-0000-0000-0000-0000000000b2.jpg');

delete from public.render_jobs;
delete from public.global_usage;
delete from public.daily_ip_usage;
update public.render_settings
  set real_tryon_enabled = true, user_daily_tryon_limit = 2,
      global_daily_tryon_limit = 20, global_total_unit_limit = 700;

create function pg_temp.reserve(p_look text, p_user text default 'a1', p_avatar text default 'b1')
returns jsonb language sql as $$
  select public.reserve_render_quota(
    ('00000000-0000-0000-0000-0000000000' || p_user)::uuid,
    encode(sha256(p_look::bytea), 'hex'),
    repeat('c', 64),
    ('00000000-0000-0000-0000-0000000000' || p_avatar)::uuid,
    '[]'::jsonb)
$$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'utc')::date $$;
create function pg_temp.tries() returns integer language sql as $$
  select try_on_count from public.daily_user_usage
  where user_id = '00000000-0000-0000-0000-0000000000a1' and day = pg_temp.today()
$$;
create temporary table job (name text primary key, id uuid);

-- Privileges --------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.reserve_render_quota(uuid,text,text,uuid,jsonb)', 'execute'), 'anon cannot reserve');
select ok(not has_function_privilege('authenticated', 'public.reserve_render_quota(uuid,text,text,uuid,jsonb)', 'execute'), 'authenticated cannot reserve');
select ok(not has_function_privilege('anon', 'public.complete_render_job(uuid,text,integer)', 'execute'), 'anon cannot complete');
select ok(not has_function_privilege('authenticated', 'public.complete_render_job(uuid,text,integer)', 'execute'), 'authenticated cannot complete');
select ok(not has_function_privilege('anon', 'public.fail_render_job(uuid,text,text,integer)', 'execute'), 'anon cannot fail or refund');
select ok(not has_function_privilege('authenticated', 'public.fail_render_job(uuid,text,text,integer)', 'execute'), 'authenticated cannot fail or refund');
select ok(not has_function_privilege('authenticated', 'public.expire_stale_render_jobs(interval)', 'execute'), 'authenticated cannot expire jobs');
select ok(not has_function_privilege('authenticated', 'public.settle_failed_render_job(uuid,text,text,integer)', 'execute'), 'authenticated cannot settle jobs');
select ok(not has_function_privilege('authenticated', 'public.consume_rate_limit(text,text,integer,integer)', 'execute'), 'authenticated cannot consume rate limits');
select ok(
  has_function_privilege('service_role', 'public.reserve_render_quota(uuid,text,text,uuid,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.complete_render_job(uuid,text,integer)', 'execute')
  and has_function_privilege('service_role', 'public.fail_render_job(uuid,text,text,integer)', 'execute')
  and has_function_privilege('service_role', 'public.consume_rate_limit(text,text,integer,integer)', 'execute'),
  'service_role keeps the calls the server makes');

-- Reserve, retry and refund -------------------------------------------------
with r as (select pg_temp.reserve('look-1') as v)
insert into job select 'first', (v->>'job_id')::uuid from r;
select isnt((select id from job where name = 'first'), null, 'First reservation succeeds');
select is(pg_temp.tries(), 1, 'Reservation charges the user once');
select is(pg_temp.reserve('look-1')->>'reason', 'in_flight', 'Same look in flight is rejected');

select public.fail_render_job((select id from job where name = 'first'), 'pipeline_error', 'boom', 1);
select is(pg_temp.tries(), 0, 'Failure refunds the reservation');
select is((select youcam_units from public.global_usage where day = pg_temp.today()), 1, 'Units spent by a failed render reach the budget');
select public.fail_render_job((select id from job where name = 'first'), 'pipeline_error', 'boom', 1);
select is((select youcam_units from public.global_usage where day = pg_temp.today()), 1, 'Failing twice does not count units twice');

with r as (select pg_temp.reserve('look-1') as v)
insert into job select 'retry', (v->>'job_id')::uuid from r;
select isnt((select id from job where name = 'retry'), null, 'A failed look can be retried');
select isnt((select id from job where name = 'retry'), (select id from job where name = 'first'), 'A retry gets a new job id');
select is((select remaining::int from (select pg_temp.reserve('look-2')->>'remaining' as remaining) r), 0, 'Remaining is reported, not null');
select is(pg_temp.reserve('look-3')->>'reason', 'user_limit', 'Daily limit is enforced');

-- Late workers cannot touch another attempt ----------------------------------
select throws_ok(
  $$select public.complete_render_job((select id from job where name = 'first'), 'x', 1)$$,
  'P0001', null, 'A settled job cannot be completed');

-- Completion ------------------------------------------------------------------
select public.complete_render_job(id, '00000000-0000-0000-0000-0000000000a1/' || id || '.jpg', 2)
  from job where name = 'retry';
select is((select youcam_units from public.render_jobs where id = (select id from job where name = 'retry')), 2, 'Completion stores the units used');
select is((select youcam_units from public.global_usage where day = pg_temp.today()), 3, 'Completion adds units to the global budget');
select is((select youcam_units from public.daily_ip_usage where day = pg_temp.today()), 3, 'Units are recorded per IP');
select is(pg_temp.reserve('look-1')->>'reason', 'cached', 'A user at the limit can still open a finished render');
select public.fail_render_job((select id from job where name = 'retry'));
select is(pg_temp.tries(), 2, 'Failing a completed job refunds nothing');

-- Stale jobs ------------------------------------------------------------------
select is(public.expire_stale_render_jobs(), 0, 'A fresh job is not expired');
alter table public.render_jobs disable trigger render_jobs_set_updated_at;
update public.render_jobs set updated_at = now() - interval '11 minutes' where status = 'queued';
alter table public.render_jobs enable trigger render_jobs_set_updated_at;
select is(pg_temp.reserve('look-2')->>'ok', 'true', 'Reserving expires the stale job for that look');
select is((select count(*)::int from public.render_jobs where error_code = 'stale'), 1, 'The dead job is kept as failed history');
select is(pg_temp.tries(), 2, 'The stale reservation was refunded before the new charge');

-- A refund goes to the day that was charged.
update public.render_jobs set reserved_on = pg_temp.today() - 1 where status = 'queued';
insert into public.daily_user_usage (day, user_id, try_on_count)
  values (pg_temp.today() - 1, '00000000-0000-0000-0000-0000000000a1', 1);
select public.fail_render_job(id) from public.render_jobs where status = 'queued';
select is(
  (select try_on_count from public.daily_user_usage
    where user_id = '00000000-0000-0000-0000-0000000000a1' and day = pg_temp.today() - 1),
  0, 'A render that crosses midnight refunds the original day');

-- Repeated billed failures -----------------------------------------------------
do $$
begin
  for i in 1..3 loop
    perform public.fail_render_job((pg_temp.reserve('bad', 'a2', 'b2')->>'job_id')::uuid, 'pipeline_error', null, 1);
  end loop;
end $$;
select is(pg_temp.reserve('bad', 'a2', 'b2')->>'reason', 'user_limit', 'Failures that cost units cannot be retried forever');

-- Global limits ------------------------------------------------------------------
update public.render_settings set global_total_unit_limit = 1;
select is(pg_temp.reserve('look-9')->>'reason', 'global_budget', 'Unit budget is enforced');
update public.render_settings set real_tryon_enabled = false;
select is(pg_temp.reserve('look-9')->>'reason', 'disabled', 'Kill switch is enforced');

-- Rate limits ----------------------------------------------------------------------
select is(
  (select array_agg(public.consume_rate_limit('t', 's', 2, 86400)) from generate_series(1, 3)),
  array[true, true, false], 'Requests over the limit are refused');
select ok(public.consume_rate_limit('t', 'other', 2, 86400), 'Subjects are counted separately');
select ok(public.consume_rate_limit('u', 's', 2, 86400), 'Buckets are counted separately');

select finish();
rollback;
