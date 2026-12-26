-- Collaborative boards: members see frozen outfit copies, never the source
-- wardrobe, Look, email or planning notes.
--
-- Clients only ever SELECT (through RLS). Every write goes through a
-- security-definer function that derives the actor from auth.uid(), except the
-- three that touch Storage objects: those are service-role only, because a
-- client that could choose image_path could read any object in the private
-- shared-previews bucket, and one that could delete rows directly would leave
-- the image behind.

begin;

create table if not exists public.boards (
  id uuid primary key default gen_random_uuid(),
  -- A board cannot outlive its owner; nobody else is entitled to inherit it.
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80 and char_length(title) <= 80),
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.board_members (
  board_id uuid not null references public.boards(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40 and char_length(display_name) <= 40),
  joined_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

create table if not exists public.board_invites (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  role text not null check (role in ('editor', 'viewer')),
  expires_at timestamptz not null,
  max_uses smallint not null check (max_uses between 1 and 20),
  uses smallint not null default 0,
  revoked_at timestamptz,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (uses between 0 and max_uses),
  check (expires_at <= created_at + interval '14 days')
);

create table if not exists public.board_looks (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards(id) on delete cascade,
  -- Deleting an account withdraws the outfits it shared. Leaving a board does not.
  added_by uuid not null references auth.users(id) on delete cascade,
  source_look_id uuid references public.saved_looks(id) on delete set null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 20000),
  image_path text not null unique check (image_path like added_by::text || '/%'),
  created_at timestamptz not null default now(),
  unique (id, board_id)
);

create table if not exists public.board_comments (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null,
  board_look_id uuid not null,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) >= 1 and char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (board_look_id, board_id) references public.board_looks(id, board_id) on delete cascade
);

create index if not exists boards_owner_idx on public.boards (owner_id);
create unique index if not exists board_members_one_owner_idx on public.board_members (board_id) where role = 'owner';
create index if not exists board_members_user_idx on public.board_members (user_id);
create index if not exists board_invites_board_idx on public.board_invites (board_id);
create index if not exists board_invites_created_by_idx on public.board_invites (created_by);
create index if not exists board_looks_board_created_idx on public.board_looks (board_id, created_at desc);
create index if not exists board_looks_added_by_idx on public.board_looks (added_by);
create index if not exists board_looks_source_idx on public.board_looks (source_look_id) where source_look_id is not null;
create index if not exists board_comments_look_created_idx on public.board_comments (board_look_id, created_at);
create index if not exists board_comments_author_idx on public.board_comments (author_id);

drop trigger if exists boards_set_updated_at on public.boards;
create trigger boards_set_updated_at
before update on public.boards
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Reads
-- ---------------------------------------------------------------------------

-- Security definer so the board_members policy does not recurse into itself.
-- Takes no argument: it can only ever describe the caller.
create or replace function public.my_board_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select board_id from public.board_members where user_id = (select auth.uid());
$$;

alter table public.boards enable row level security;
alter table public.board_members enable row level security;
alter table public.board_invites enable row level security;
alter table public.board_looks enable row level security;
alter table public.board_comments enable row level security;

create policy "boards_select_member"
on public.boards for select to authenticated
using (id in (select public.my_board_ids()));

create policy "board_members_select_member"
on public.board_members for select to authenticated
using (board_id in (select public.my_board_ids()));

create policy "board_invites_select_owner"
on public.board_invites for select to authenticated
using (board_id in (select id from public.boards where owner_id = (select auth.uid())));

create policy "board_looks_select_member"
on public.board_looks for select to authenticated
using (board_id in (select public.my_board_ids()));

create policy "board_comments_select_member"
on public.board_comments for select to authenticated
using (board_id in (select public.my_board_ids()));

revoke all on public.boards, public.board_members, public.board_invites, public.board_looks, public.board_comments
  from public, anon, authenticated;
grant select on public.boards, public.board_members, public.board_comments to authenticated;
-- token_hash, image_path and source_look_id are deliberately not granted.
grant select (id, board_id, role, expires_at, max_uses, uses, revoked_at, created_by, created_at)
  on public.board_invites to authenticated;
grant select (id, board_id, added_by, snapshot, created_at)
  on public.board_looks to authenticated;
grant all on public.boards, public.board_members, public.board_invites, public.board_looks, public.board_comments
  to service_role;

-- ---------------------------------------------------------------------------
-- Internal helpers (not executable by any API role)
-- ---------------------------------------------------------------------------

create or replace function public.require_board_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  -- Guests hold the authenticated role too.
  if coalesce(auth.jwt() ->> 'is_anonymous', 'false') <> 'false' then
    raise exception 'permanent_account_required' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- Locks the board, so every write to one board is serialized: role checks and
-- caps that follow cannot be raced by a concurrent join, removal or insert.
create or replace function public.require_board_role(p_user_id uuid, p_board_id uuid, p_roles text[])
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
begin
  perform 1 from public.boards where id = p_board_id for no key update;
  select role into v_role from public.board_members where board_id = p_board_id and user_id = p_user_id;
  if v_role is null then raise exception 'board_not_found' using errcode = 'P0002'; end if;
  if v_role <> all (p_roles) then raise exception 'board_forbidden' using errcode = '42501'; end if;
  return v_role;
end;
$$;

-- ---------------------------------------------------------------------------
-- Writes by the signed-in user
-- ---------------------------------------------------------------------------

create or replace function public.create_board(p_title text, p_description text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
  v_board_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('boards:' || v_user_id::text, 0));
  if (select count(*) from public.boards where owner_id = v_user_id) >= 20 then
    raise exception 'board_limit_reached';
  end if;
  insert into public.boards (owner_id, title, description)
  values (v_user_id, p_title, p_description)
  returning id into v_board_id;
  insert into public.board_members (board_id, user_id, role, display_name)
  values (v_board_id, v_user_id, 'owner', p_display_name);
  return v_board_id;
end;
$$;

create or replace function public.update_board(p_board_id uuid, p_title text, p_description text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_board_role(public.require_board_user(), p_board_id, array['owner']);
  update public.boards set title = p_title, description = p_description where id = p_board_id;
end;
$$;

create or replace function public.create_board_invite(
  p_board_id uuid, p_token_hash text, p_role text, p_expires_in_days integer, p_max_uses integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
  v_invite_id uuid;
begin
  perform public.require_board_role(v_user_id, p_board_id, array['owner']);
  delete from public.board_invites where board_id = p_board_id and expires_at <= now();
  if (select count(*) from public.board_invites where board_id = p_board_id) >= 50 then
    raise exception 'invite_limit_reached';
  end if;
  insert into public.board_invites (board_id, token_hash, role, expires_at, max_uses, created_by)
  values (p_board_id, p_token_hash, p_role, now() + make_interval(days => p_expires_in_days), p_max_uses, v_user_id)
  returning id into v_invite_id;
  return v_invite_id;
end;
$$;

create or replace function public.revoke_board_invite(p_board_id uuid, p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.require_board_role(public.require_board_user(), p_board_id, array['owner']);
  update public.board_invites set revoked_at = coalesce(revoked_at, now())
  where id = p_invite_id and board_id = p_board_id;
  if not found then raise exception 'invite_not_found' using errcode = 'P0002'; end if;
end;
$$;

-- joined_board_id is set only when the caller is already a member.
create or replace function public.preview_board_invite(p_token text)
returns table (board_title text, inviter_name text, role text, joined_board_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
begin
  return query
    select board.title, inviter.display_name, invite.role, mine.board_id
    from public.board_invites invite
    join public.boards board on board.id = invite.board_id
    join public.board_members inviter on inviter.board_id = invite.board_id and inviter.user_id = invite.created_by
    left join public.board_members mine on mine.board_id = invite.board_id and mine.user_id = v_user_id
    where invite.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
      and (mine.board_id is not null
        or (invite.revoked_at is null and invite.expires_at > now() and invite.uses < invite.max_uses));
  if not found then raise exception 'invite_invalid' using errcode = 'P0002'; end if;
end;
$$;

create or replace function public.accept_board_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
  v_hash text := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  v_board_id uuid;
  v_role text;
begin
  select board_id into v_board_id from public.board_invites where token_hash = v_hash;
  if v_board_id is null then raise exception 'invite_invalid' using errcode = 'P0002'; end if;

  perform 1 from public.boards where id = v_board_id for no key update;
  -- An existing member keeps their role and does not use up the link.
  if exists (select 1 from public.board_members where board_id = v_board_id and user_id = v_user_id) then
    return v_board_id;
  end if;

  -- Read again under the lock: the link may have been used up or revoked meanwhile.
  select role into v_role from public.board_invites
  where token_hash = v_hash and revoked_at is null and expires_at > now() and uses < max_uses;
  if v_role is null then raise exception 'invite_invalid' using errcode = 'P0002'; end if;
  if (select count(*) from public.board_members where board_id = v_board_id) >= 20 then
    raise exception 'member_limit_reached';
  end if;

  insert into public.board_members (board_id, user_id, role, display_name)
  values (v_board_id, v_user_id, v_role, p_display_name);
  update public.board_invites set uses = uses + 1 where token_hash = v_hash;
  return v_board_id;
end;
$$;

create or replace function public.set_board_member_role(p_board_id uuid, p_user_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_board_user();
begin
  perform public.require_board_role(v_actor, p_board_id, array['owner']);
  if p_role is null or p_role not in ('editor', 'viewer') then raise exception 'invalid_role'; end if;
  if p_user_id = v_actor then raise exception 'owner_is_fixed'; end if;
  update public.board_members set role = p_role where board_id = p_board_id and user_id = p_user_id;
  if not found then raise exception 'member_not_found' using errcode = 'P0002'; end if;
  -- Otherwise a demoted editor could leave and rejoin through an open editor link.
  if p_role = 'viewer' then
    update public.board_invites set revoked_at = now()
    where board_id = p_board_id and role = 'editor' and revoked_at is null;
  end if;
end;
$$;

create or replace function public.remove_board_member(p_board_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_board_user();
  v_role text;
begin
  v_role := public.require_board_role(v_actor, p_board_id, array['owner', 'editor', 'viewer']);
  if v_role = 'owner' and p_user_id = v_actor then raise exception 'owner_is_fixed'; end if;
  if v_role <> 'owner' and p_user_id is distinct from v_actor then
    raise exception 'board_forbidden' using errcode = '42501';
  end if;
  delete from public.board_members where board_id = p_board_id and user_id = p_user_id;
  if not found then raise exception 'member_not_found' using errcode = 'P0002'; end if;
  -- A removed member may still hold a working link.
  if v_role = 'owner' then
    update public.board_invites set revoked_at = now() where board_id = p_board_id and revoked_at is null;
  end if;
end;
$$;

create or replace function public.add_board_comment(p_board_id uuid, p_board_look_id uuid, p_body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
  v_comment_id uuid;
begin
  perform public.require_board_role(v_user_id, p_board_id, array['owner', 'editor', 'viewer']);
  if not exists (select 1 from public.board_looks where id = p_board_look_id and board_id = p_board_id) then
    raise exception 'board_look_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.board_comments where board_look_id = p_board_look_id) >= 200 then
    raise exception 'comment_limit_reached';
  end if;
  insert into public.board_comments (board_id, board_look_id, author_id, body)
  values (p_board_id, p_board_look_id, v_user_id, p_body)
  returning id into v_comment_id;
  return v_comment_id;
end;
$$;

create or replace function public.delete_board_comment(p_board_id uuid, p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := public.require_board_user();
  v_role text;
  v_author_id uuid;
begin
  v_role := public.require_board_role(v_user_id, p_board_id, array['owner', 'editor', 'viewer']);
  select author_id into v_author_id from public.board_comments where id = p_comment_id and board_id = p_board_id;
  if v_author_id is null then raise exception 'comment_not_found' using errcode = 'P0002'; end if;
  if v_role <> 'owner' and v_author_id <> v_user_id then
    raise exception 'board_forbidden' using errcode = '42501';
  end if;
  delete from public.board_comments where id = p_comment_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Writes that own a Storage object: service role only. p_actor_id must come
-- from a verified, permanent session.
-- ---------------------------------------------------------------------------

create or replace function public.add_board_look(
  p_actor_id uuid, p_board_id uuid, p_source_look_id uuid, p_snapshot jsonb, p_image_path text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_look_id uuid;
begin
  perform public.require_board_role(p_actor_id, p_board_id, array['owner', 'editor']);
  if not exists (select 1 from public.saved_looks where id = p_source_look_id and user_id = p_actor_id and origin = 'manual') then
    raise exception 'source_look_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.board_looks where board_id = p_board_id) >= 100 then
    raise exception 'look_limit_reached';
  end if;
  insert into public.board_looks (board_id, added_by, source_look_id, snapshot, image_path)
  values (p_board_id, p_actor_id, p_source_look_id, p_snapshot, p_image_path)
  returning id into v_look_id;
  update public.boards set updated_at = now() where id = p_board_id;
  return v_look_id;
end;
$$;

-- Both deletes return the image paths the caller must remove from Storage.
create or replace function public.delete_board_look(p_actor_id uuid, p_board_id uuid, p_board_look_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_added_by uuid;
  v_image_path text;
begin
  v_role := public.require_board_role(p_actor_id, p_board_id, array['owner', 'editor']);
  select added_by into v_added_by from public.board_looks where id = p_board_look_id and board_id = p_board_id;
  if v_added_by is null then raise exception 'board_look_not_found' using errcode = 'P0002'; end if;
  if v_role <> 'owner' and v_added_by <> p_actor_id then
    raise exception 'board_forbidden' using errcode = '42501';
  end if;
  delete from public.board_looks where id = p_board_look_id returning image_path into v_image_path;
  return v_image_path;
end;
$$;

create or replace function public.delete_board(p_actor_id uuid, p_board_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_image_paths text[];
begin
  perform public.require_board_role(p_actor_id, p_board_id, array['owner']);
  select coalesce(array_agg(image_path), '{}') into v_image_paths from public.board_looks where board_id = p_board_id;
  delete from public.boards where id = p_board_id;
  return v_image_paths;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges (default grants give anon everything)
-- ---------------------------------------------------------------------------

revoke all on function public.require_board_user() from public, anon, authenticated, service_role;
revoke all on function public.require_board_role(uuid, uuid, text[]) from public, anon, authenticated, service_role;

revoke all on function
  public.my_board_ids(),
  public.create_board(text, text, text),
  public.update_board(uuid, text, text),
  public.create_board_invite(uuid, text, text, integer, integer),
  public.revoke_board_invite(uuid, uuid),
  public.preview_board_invite(text),
  public.accept_board_invite(text, text),
  public.set_board_member_role(uuid, uuid, text),
  public.remove_board_member(uuid, uuid),
  public.add_board_comment(uuid, uuid, text),
  public.delete_board_comment(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.my_board_ids(),
  public.create_board(text, text, text),
  public.update_board(uuid, text, text),
  public.create_board_invite(uuid, text, text, integer, integer),
  public.revoke_board_invite(uuid, uuid),
  public.preview_board_invite(text),
  public.accept_board_invite(text, text),
  public.set_board_member_role(uuid, uuid, text),
  public.remove_board_member(uuid, uuid),
  public.add_board_comment(uuid, uuid, text),
  public.delete_board_comment(uuid, uuid)
to authenticated;

revoke all on function
  public.add_board_look(uuid, uuid, uuid, jsonb, text),
  public.delete_board_look(uuid, uuid, uuid),
  public.delete_board(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.add_board_look(uuid, uuid, uuid, jsonb, text),
  public.delete_board_look(uuid, uuid, uuid),
  public.delete_board(uuid, uuid)
to service_role;

commit;
