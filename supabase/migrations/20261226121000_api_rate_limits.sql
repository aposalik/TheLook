-- TheLook: request limits for routes that call paid or outbound services.
-- Kept in Postgres because serverless instances do not share memory.

begin;

create table if not exists public.api_rate_limits (
  bucket        text not null,
  subject       text not null,   -- user id, or HMAC of the client IP
  window_start  timestamptz not null,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (bucket, subject, window_start)
);
create index if not exists api_rate_limits_window_idx
  on public.api_rate_limits (window_start);

alter table public.api_rate_limits enable row level security;
revoke all on public.api_rate_limits from anon, authenticated;

-- Count one request in a fixed window. Returns false once p_limit is exceeded.
-- The upsert is a single statement, so concurrent callers cannot lose a count.
create or replace function public.consume_rate_limit(
  p_bucket         text,
  p_subject        text,
  p_limit          integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_count integer;
begin
  insert into public.api_rate_limits (bucket, subject, window_start, request_count)
  values (p_bucket, p_subject, v_window, 1)
  on conflict (bucket, subject, window_start) do update
    set request_count = public.api_rate_limits.request_count + 1
  returning request_count into v_count;

  -- Clean up only when a window opens, so the common path stays one write.
  if v_count = 1 then
    delete from public.api_rate_limits
      where (bucket, subject, window_start) in (
        select bucket, subject, window_start from public.api_rate_limits
        where window_start < now() - interval '2 days'
        limit 500
        for update skip locked
      );
  end if;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;

commit;
