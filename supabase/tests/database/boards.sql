begin;

select plan(85);

-- 1 owner, 2 editor, 3 viewer, 4 stranger, 5 removed member, 6 guest, 7-9 spare.
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_anonymous
)
select
  ('00000000-0000-0000-0000-0000000000b' || n)::uuid, 'authenticated', 'authenticated',
  'board-' || n || '@example.test', '', now(), now(), now(), '{}', '{}', n = 6
from generate_series(1, 9) n;

insert into public.saved_looks (id, user_id, formula, origin)
values
  ('40000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b1', 'manual', 'manual'),
  ('40000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000b2', 'manual', 'manual'),
  ('40000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000b2', 'generated', 'generated');

create function pg_temp.act_as(n integer) returns void language plpgsql as $$
declare v_id text := '00000000-0000-0000-0000-0000000000b' || n;
begin
  perform set_config('request.jwt.claim.sub', v_id, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_id, 'role', 'authenticated', 'is_anonymous', n = 6)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.hash(p_token text) returns text language sql as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;
-- Ids generated along the way, shared between roles.
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, service_role, anon;
create function pg_temp.id(p_name text) returns uuid language sql stable as $$ select id from ids where name = p_name $$;

-- ---------------------------------------------------------------- creation
select pg_temp.act_as(1);
insert into ids select 'board', public.create_board('Client looks', 'Spring', 'Ada');
insert into ids select 'other_board', public.create_board('Private board', '', 'Ada');
select results_eq(
  $$select role, display_name from public.board_members where board_id = pg_temp.id('board')$$,
  $$values ('owner'::text, 'Ada'::text)$$,
  'Creating a board makes the caller its owner'
);
select throws_ok($$select public.create_board('  ', '', 'Ada')$$, '23514', null, 'A blank title is rejected');
select throws_ok($$select public.create_board('Title', '', '')$$, '23514', null, 'A blank display name is rejected');

insert into ids select 'editor_invite', public.create_board_invite(pg_temp.id('board'), pg_temp.hash('editor-token'), 'editor', 14, 1);
insert into ids select 'viewer_invite', public.create_board_invite(pg_temp.id('board'), pg_temp.hash('viewer-token'), 'viewer', 7, 2);
select throws_ok(
  $$select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('x'), 'owner', 7, 1)$$,
  '23514', null, 'An invite cannot grant ownership'
);
select throws_ok(
  $$select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('x'), 'viewer', 15, 1)$$,
  '23514', null, 'An invite cannot last longer than 14 days'
);
select throws_ok(
  $$select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('x'), 'viewer', 7, 21)$$,
  '23514', null, 'An invite cannot allow more uses than a board has seats'
);
select throws_ok($$select token_hash from public.board_invites$$, '42501', null, 'Even the owner cannot read token hashes');
select is((select count(*)::integer from public.board_invites), 2, 'The owner can list invites');

-- ---------------------------------------------------------------- joining
select pg_temp.act_as(6);
select throws_ok($$select * from public.preview_board_invite('editor-token')$$, '42501', 'permanent_account_required', 'A guest cannot preview an invite');
select throws_ok($$select public.accept_board_invite('editor-token', 'Guest')$$, '42501', 'permanent_account_required', 'A guest cannot join');
select throws_ok($$select public.create_board('Guest board', '', 'Guest')$$, '42501', 'permanent_account_required', 'A guest cannot create a board');

select pg_temp.act_as(2);
select results_eq(
  $$select * from public.preview_board_invite('editor-token')$$,
  $$values ('Client looks'::text, 'Ada'::text, 'editor'::text, null::uuid)$$,
  'A preview shows the title, inviter and role'
);
select is((select count(*)::integer from public.board_members), 0, 'Previewing does not join');
select throws_ok($$select public.accept_board_invite(pg_temp.hash('editor-token'), 'Ed')$$, 'P0002', 'invite_invalid', 'The stored hash is not itself a credential');
select throws_ok($$select public.accept_board_invite('editor-token', ' ')$$, '23514', null, 'Joining needs a display name');
select is(public.accept_board_invite('editor-token', 'Ed'), pg_temp.id('board'), 'The editor joins');
select is(public.accept_board_invite('editor-token', 'Other name'), pg_temp.id('board'), 'Accepting an exhausted link again is idempotent for a member');
select is(public.accept_board_invite('viewer-token', 'Ed'), pg_temp.id('board'), 'A member may open a link for another role');
select results_eq(
  $$select role, display_name from public.board_members where user_id = '00000000-0000-0000-0000-0000000000b2'$$,
  $$values ('editor'::text, 'Ed'::text)$$,
  'Re-accepting never changes a role or name'
);

select pg_temp.act_as(3);
select throws_ok($$select public.accept_board_invite('editor-token', 'Vi')$$, 'P0002', 'invite_invalid', 'A single-use link cannot be replayed by someone else');
select throws_ok($$select * from public.preview_board_invite('editor-token')$$, 'P0002', 'invite_invalid', 'An exhausted link cannot be previewed');
select lives_ok($$select public.accept_board_invite('viewer-token', 'Vi')$$, 'The viewer joins');
select pg_temp.act_as(5);
select lives_ok($$select public.accept_board_invite('viewer-token', 'Rem')$$, 'Members re-opening the link did not use it up');
select pg_temp.act_as(4);
select throws_ok($$select public.accept_board_invite('viewer-token', 'Stranger')$$, 'P0002', 'invite_invalid', 'The link stops at max uses');
select throws_ok($$select public.accept_board_invite('wrong-token', 'Stranger')$$, 'P0002', 'invite_invalid', 'A wrong token gives the same error');

-- Expired and revoked links.
reset role;
insert into public.board_invites (board_id, token_hash, role, created_at, expires_at, max_uses, created_by)
values (pg_temp.id('board'), pg_temp.hash('expired-token'), 'editor', now() - interval '3 days', now() - interval '1 minute', 5, '00000000-0000-0000-0000-0000000000b1');
select pg_temp.act_as(1);
insert into ids select 'revoked_invite', public.create_board_invite(pg_temp.id('other_board'), pg_temp.hash('revoked-token'), 'editor', 7, 5);
select throws_ok($$select public.revoke_board_invite(pg_temp.id('board'), pg_temp.id('revoked_invite'))$$, 'P0002', 'invite_not_found', 'An invite can only be revoked through its own board');
select lives_ok($$select public.revoke_board_invite(pg_temp.id('other_board'), pg_temp.id('revoked_invite'))$$, 'The owner revokes an invite');
select pg_temp.act_as(4);
select throws_ok($$select public.accept_board_invite('expired-token', 'Stranger')$$, 'P0002', 'invite_invalid', 'An expired link gives the same error');
select throws_ok($$select public.accept_board_invite('revoked-token', 'Stranger')$$, 'P0002', 'invite_invalid', 'A revoked link gives the same error');

-- ---------------------------------------------------------------- outfits (server only)
select pg_temp.act_as(2);
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{}', '00000000-0000-0000-0000-0000000000b2/x.webp')$$,
  '42501', null, 'A client cannot supply its own snapshot or image path'
);
select throws_ok($$select public.delete_board_look('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'), gen_random_uuid())$$, '42501', null, 'A client cannot delete outfits as another actor');
select throws_ok($$select public.delete_board('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'))$$, '42501', null, 'A client cannot delete a board as another actor');
select throws_ok($$select public.require_board_role('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'), array['owner'])$$, '42501', null, 'Clients cannot ask about another user''s role');

set local role service_role;
insert into ids select 'owner_look', public.add_board_look('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b1', '{"version":1}', '00000000-0000-0000-0000-0000000000b1/1.webp');
insert into ids select 'editor_look', public.add_board_look('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{"version":1}', '00000000-0000-0000-0000-0000000000b2/1.webp');
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b3', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{}', '00000000-0000-0000-0000-0000000000b3/1.webp')$$,
  '42501', 'board_forbidden', 'A viewer cannot add outfits'
);
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b4', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{}', '00000000-0000-0000-0000-0000000000b4/1.webp')$$,
  'P0002', 'board_not_found', 'A stranger cannot tell that the board exists'
);
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{}', '00000000-0000-0000-0000-0000000000b1/2.webp')$$,
  'P0002', 'source_look_not_found', 'Another member''s Look cannot be added'
);
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000f2', '{}', '00000000-0000-0000-0000-0000000000b2/2.webp')$$,
  'P0002', 'source_look_not_found', 'A Fitting Room Look cannot be added'
);
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b2', '{}', '00000000-0000-0000-0000-0000000000b1/9.webp')$$,
  '23514', null, 'An image path must belong to the person adding it'
);
select throws_ok($$select public.delete_board_look('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'), pg_temp.id('owner_look'))$$, '42501', 'board_forbidden', 'An editor cannot remove another member''s outfit');
select throws_ok($$select public.delete_board_look('00000000-0000-0000-0000-0000000000b3', pg_temp.id('board'), pg_temp.id('editor_look'))$$, '42501', 'board_forbidden', 'A viewer cannot remove outfits');
select throws_ok($$select public.delete_board('00000000-0000-0000-0000-0000000000b2', pg_temp.id('board'))$$, '42501', 'board_forbidden', 'An editor cannot delete the board');

-- ---------------------------------------------------------------- viewer
select pg_temp.act_as(3);
select is((select count(*)::integer from public.boards), 1, 'The viewer sees only the board they joined');
select is((select count(*)::integer from public.board_members), 4, 'The viewer sees its members');
select is((select count(snapshot)::integer from public.board_looks), 2, 'The viewer sees its outfits');
select throws_ok($$select image_path from public.board_looks$$, '42501', null, 'Members cannot read image paths');
select throws_ok($$select source_look_id from public.board_looks$$, '42501', null, 'Members cannot read source Look ids');
select is((select count(*)::integer from public.board_invites), 0, 'The viewer cannot see invites');
select is_empty($$select 1 from public.saved_looks$$, 'Membership gives no access to original Looks');
select throws_ok($$select public.update_board(pg_temp.id('board'), 'Hacked', '')$$, '42501', 'board_forbidden', 'A viewer cannot rename the board');
select throws_ok($$select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('x'), 'editor', 7, 1)$$, '42501', 'board_forbidden', 'A viewer cannot invite');
select throws_ok($$select public.set_board_member_role(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b3', 'editor')$$, '42501', 'board_forbidden', 'A viewer cannot promote themselves');
select throws_ok($$select public.remove_board_member(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b2')$$, '42501', 'board_forbidden', 'A viewer cannot remove others');
insert into ids select 'viewer_comment', public.add_board_comment(pg_temp.id('board'), pg_temp.id('owner_look'), 'Love it');
select throws_ok($$select public.add_board_comment(pg_temp.id('board'), pg_temp.id('owner_look'), repeat('x', 1001))$$, '23514', null, 'Long comments are rejected');
select throws_ok($$select public.add_board_comment(pg_temp.id('other_board'), pg_temp.id('owner_look'), 'x')$$, 'P0002', 'board_not_found', 'A board the viewer is not in stays hidden');

-- Direct table writes are closed to every signed-in user, the owner included.
select pg_temp.act_as(1);
select throws_ok($$insert into public.boards (owner_id, title) values (auth.uid(), 'x')$$, '42501', null, 'No direct board insert');
select throws_ok($$update public.boards set owner_id = auth.uid()$$, '42501', null, 'No direct board update');
select throws_ok($$delete from public.boards$$, '42501', null, 'No direct board delete');
select throws_ok($$insert into public.board_members (board_id, user_id, role, display_name) values (pg_temp.id('board'), auth.uid(), 'owner', 'x')$$, '42501', null, 'No direct membership insert');
select throws_ok($$update public.board_members set role = 'owner'$$, '42501', null, 'No direct role update');
select throws_ok($$update public.board_invites set uses = 0$$, '42501', null, 'No direct invite update');
select throws_ok(
  $$insert into public.board_looks (board_id, added_by, snapshot, image_path) values (pg_temp.id('board'), auth.uid(), '{}', auth.uid() || '/x.webp')$$,
  '42501', null, 'No direct outfit insert'
);
select throws_ok($$update public.board_looks set snapshot = '{}'$$, '42501', null, 'No direct outfit update');
select throws_ok(
  $$insert into public.board_comments (board_id, board_look_id, author_id, body) values (pg_temp.id('board'), pg_temp.id('owner_look'), auth.uid(), 'x')$$,
  '42501', null, 'No direct comment insert'
);

-- ---------------------------------------------------------------- comments, roles, removal
select pg_temp.act_as(2);
select throws_ok($$select public.delete_board_comment(pg_temp.id('board'), pg_temp.id('viewer_comment'))$$, '42501', 'board_forbidden', 'An editor cannot delete someone else''s comment');
insert into ids select 'editor_comment', public.add_board_comment(pg_temp.id('board'), pg_temp.id('owner_look'), 'Agreed');
select lives_ok($$select public.delete_board_comment(pg_temp.id('board'), pg_temp.id('editor_comment'))$$, 'Authors delete their own comments');

select pg_temp.act_as(1);
select throws_ok($$select public.remove_board_member(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b1')$$, 'P0001', 'owner_is_fixed', 'The owner cannot leave');
select throws_ok($$select public.set_board_member_role(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b1', 'viewer')$$, 'P0001', 'owner_is_fixed', 'The owner cannot be demoted');
select throws_ok($$select public.set_board_member_role(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b2', 'owner')$$, 'P0001', 'invalid_role', 'Nobody can be promoted to owner');
select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('open-editor'), 'editor', 7, 5);
select public.set_board_member_role(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b2', 'viewer');
select ok((select bool_and(revoked_at is not null) from public.board_invites where role = 'editor'), 'Demoting an editor closes open editor links');
select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('open-viewer'), 'viewer', 7, 5);
select lives_ok($$select public.remove_board_member(pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b5')$$, 'The owner removes a member');

select pg_temp.act_as(5);
select is_empty(
  $$select board_id from public.board_members union all select id from public.boards union all select id from public.board_looks union all select id from public.board_comments$$,
  'A removed member loses all access at once'
);
select throws_ok($$select public.accept_board_invite('open-viewer', 'Rem')$$, 'P0002', 'invite_invalid', 'A removed member cannot rejoin through an open link');
select throws_ok($$select public.add_board_comment(pg_temp.id('board'), pg_temp.id('owner_look'), 'x')$$, 'P0002', 'board_not_found', 'A removed member cannot comment');

-- ---------------------------------------------------------------- stranger, guest, anon
select pg_temp.act_as(4);
select is_empty(
  $$select board_id from public.board_members union all select id from public.boards union all select id from public.board_looks union all select id from public.board_comments union all select id from public.board_invites$$,
  'A stranger sees nothing'
);
select pg_temp.act_as(6);
select is_empty($$select id from public.boards$$, 'A guest sees nothing');
set local role anon;
select throws_ok($$select id from public.boards$$, '42501', null, 'anon cannot read boards');
select throws_ok($$select public.accept_board_invite('open-viewer', 'x')$$, '42501', null, 'anon cannot accept invites');
select throws_ok($$select public.my_board_ids()$$, '42501', null, 'anon cannot call the membership helper');

-- ---------------------------------------------------------------- caps
reset role;
insert into public.boards (owner_id, title) select '00000000-0000-0000-0000-0000000000b7', 'Board ' || n from generate_series(1, 20) n;
insert into auth.users (id, email) select gen_random_uuid(), 'filler-' || n || '@example.test' from generate_series(1, 17) n;
insert into public.board_members (board_id, user_id, role, display_name)
select pg_temp.id('board'), id, 'viewer', 'Filler' from auth.users where email like 'filler-%';
insert into public.board_looks (board_id, added_by, snapshot, image_path)
select pg_temp.id('board'), '00000000-0000-0000-0000-0000000000b1', '{}', '00000000-0000-0000-0000-0000000000b1/fill-' || n from generate_series(1, 98) n;
insert into public.board_comments (board_id, board_look_id, author_id, body)
select pg_temp.id('board'), pg_temp.id('owner_look'), '00000000-0000-0000-0000-0000000000b1', 'x' from generate_series(1, 199);

select pg_temp.act_as(7);
select throws_ok($$select public.create_board('One more', '', 'Seven')$$, 'P0001', 'board_limit_reached', 'A 21st board is refused');
select pg_temp.act_as(1);
select public.create_board_invite(pg_temp.id('board'), pg_temp.hash('full-board'), 'viewer', 7, 5);
select throws_ok($$select public.add_board_comment(pg_temp.id('board'), pg_temp.id('owner_look'), 'x')$$, 'P0001', 'comment_limit_reached', 'A 201st comment is refused');
select pg_temp.act_as(8);
select throws_ok($$select public.accept_board_invite('full-board', 'Eight')$$, 'P0001', 'member_limit_reached', 'A 21st member is refused');
set local role service_role;
select throws_ok(
  $$select public.add_board_look('00000000-0000-0000-0000-0000000000b1', pg_temp.id('board'), '40000000-0000-0000-0000-0000000000b1', '{}', '00000000-0000-0000-0000-0000000000b1/over.webp')$$,
  'P0001', 'look_limit_reached', 'A 101st outfit is refused'
);

-- ---------------------------------------------------------------- deleting Looks and accounts
reset role;
delete from public.saved_looks where id = '40000000-0000-0000-0000-0000000000b1';
select results_eq(
  $$select snapshot, source_look_id from public.board_looks where id = pg_temp.id('owner_look')$$,
  $$values ('{"version":1}'::jsonb, null::uuid)$$,
  'The frozen copy survives deletion of its source Look'
);
delete from auth.users where id = '00000000-0000-0000-0000-0000000000b2';
select results_eq(
  $$select (select count(*)::integer from public.boards where id = pg_temp.id('board')),
           (select count(*)::integer from public.board_looks where id = pg_temp.id('editor_look')),
           (select count(*)::integer from public.board_members where board_id = pg_temp.id('board') and display_name = 'Ed')$$,
  $$values (1, 0, 0)$$,
  'Deleting a member''s account withdraws their outfits and keeps the board'
);
delete from auth.users where id = '00000000-0000-0000-0000-0000000000b1';
select is_empty(
  $$select id from public.boards where id = pg_temp.id('board') union all select board_id from public.board_members where board_id = pg_temp.id('board') union all select id from public.board_comments where board_id = pg_temp.id('board')$$,
  'Deleting the owner''s account removes the whole board'
);

select * from finish();
rollback;
