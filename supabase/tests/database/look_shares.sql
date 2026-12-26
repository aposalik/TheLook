begin;

select plan(28);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_anonymous
)
values
  ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'share-a@example.test', '', now(), now(), now(), '{}', '{}', false),
  ('00000000-0000-0000-0000-0000000000a2', 'authenticated', 'authenticated', 'share-b@example.test', '', now(), now(), now(), '{}', '{}', false);

insert into public.saved_looks (id, user_id, formula, origin, stylist_title)
values
  ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'manual', 'manual', 'A outfit'),
  ('40000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', 'manual', 'manual', 'B outfit');

-- The server writes with the service role.
set local role service_role;

select lives_ok(
  $$insert into public.look_shares (id, user_id, look_id, token_hash, snapshot, image_path) values
    ('50000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1',
     repeat('a', 64), '{"version":1}', '00000000-0000-0000-0000-0000000000a1/60000000-0000-0000-0000-0000000000a1.webp'),
    ('50000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a2', '40000000-0000-0000-0000-0000000000a2',
     repeat('b', 64), '{"version":1}', '00000000-0000-0000-0000-0000000000a2/60000000-0000-0000-0000-0000000000a2.webp')$$,
  'The service role can create shares'
);
select throws_ok(
  $$insert into public.look_shares (user_id, look_id, token_hash, snapshot, image_path) values
    ('00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1',
     repeat('c', 64), '{}', '00000000-0000-0000-0000-0000000000a1/60000000-0000-0000-0000-0000000000a3.webp')$$,
  '23505', null, 'A Look cannot have two active shares'
);
select throws_ok(
  $$insert into public.look_shares (user_id, look_id, token_hash, snapshot, image_path, revoked_at) values
    ('00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a2',
     repeat('c', 64), '{}', '00000000-0000-0000-0000-0000000000a1/60000000-0000-0000-0000-0000000000a3.webp', now())$$,
  '23503', null, 'A share cannot reference a Look owned by someone else'
);
select throws_ok(
  $$update public.look_shares set image_path = '00000000-0000-0000-0000-0000000000a2/60000000-0000-0000-0000-0000000000a2.webp'
    where id = '50000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'A share image must be in its owner folder'
);
select throws_ok(
  $$update public.look_shares set image_path = '00000000-0000-0000-0000-0000000000a1/../00000000-0000-0000-0000-0000000000a2/x.webp'
    where id = '50000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'A share image path cannot traverse out of its owner folder'
);

-- Owner
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);

select results_eq(
  $$select look_id from public.look_shares$$,
  $$values ('40000000-0000-0000-0000-0000000000a1'::uuid)$$,
  'An owner sees only their own share status'
);
select throws_ok('select token_hash from public.look_shares', '42501', null, 'An owner cannot read token_hash');
select throws_ok('select snapshot from public.look_shares', '42501', null, 'An owner cannot read snapshot');
select throws_ok('select image_path from public.look_shares', '42501', null, 'An owner cannot read image_path');
select throws_ok(
  $$insert into public.look_shares (user_id, look_id, token_hash, snapshot, image_path, revoked_at) values
    ('00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1',
     repeat('d', 64), '{}', '00000000-0000-0000-0000-0000000000a1/60000000-0000-0000-0000-0000000000a4.webp', now())$$,
  '42501', null, 'An owner cannot insert a forged share'
);
select throws_ok(
  $$update public.look_shares set expires_at = null$$,
  '42501', null, 'An owner cannot update a share directly'
);
select throws_ok('delete from public.look_shares', '42501', null, 'An owner cannot delete a share directly');
select throws_ok(
  $$select public.hit_share_rate_limit(repeat('a', 64), 1)$$,
  '42501', null, 'Signed-in users cannot call the rate limiter'
);
select throws_ok('select 1 from public.share_rate_limits', '42501', null, 'Signed-in users cannot read rate limits');

-- Stranger
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a2', true);
select is_empty(
  $$select id from public.look_shares where look_id = '40000000-0000-0000-0000-0000000000a1'$$,
  'A stranger cannot see that a Look is shared'
);

-- Anonymous visitor
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select throws_ok('select id from public.look_shares', '42501', null, 'anon cannot read shares');
select throws_ok('delete from public.look_shares', '42501', null, 'anon cannot delete shares');
select throws_ok('select 1 from public.share_rate_limits', '42501', null, 'anon cannot read rate limits');
select throws_ok(
  $$select public.hit_share_rate_limit(repeat('a', 64), 1)$$,
  '42501', null, 'anon cannot call the rate limiter'
);

-- Rate limiter. The window is pinned to the future so a minute boundary cannot
-- fall between assertions.
reset role;
insert into public.share_rate_limits values
  (repeat('1', 64), date_trunc('minute', now()) + interval '1 hour', 1),
  (repeat('2', 64), now() - interval '1 hour', 99),
  (repeat('3', 64), now() - interval '1 hour', 99);
set local role service_role;
select ok(public.hit_share_rate_limit(repeat('1', 64), 3), 'The request before the limit is allowed');
select ok(public.hit_share_rate_limit(repeat('1', 64), 3), 'The request at the limit is allowed');
select ok(not public.hit_share_rate_limit(repeat('1', 64), 3), 'The request over the limit is refused');
select ok(public.hit_share_rate_limit(repeat('4', 64), 3), 'Another IP is counted separately');
reset role;
select is_empty(
  $$select 1 from public.share_rate_limits where ip_hash in (repeat('2', 64), repeat('3', 64))$$,
  'Old windows are cleaned up'
);
insert into public.share_rate_limits values (repeat('2', 64), now() - interval '2 minutes', 99);
select ok(public.hit_share_rate_limit(repeat('2', 64), 3), 'A new window starts from zero');

-- Revoking frees the Look for a new link; deleting the Look removes every share.
update public.look_shares set revoked_at = now() where id = '50000000-0000-0000-0000-0000000000a1';
select lives_ok(
  $$insert into public.look_shares (user_id, look_id, token_hash, snapshot, image_path) values
    ('00000000-0000-0000-0000-0000000000a1', '40000000-0000-0000-0000-0000000000a1',
     repeat('e', 64), '{}', '00000000-0000-0000-0000-0000000000a1/60000000-0000-0000-0000-0000000000a5.webp')$$,
  'A Look can be shared again after its link is revoked'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select lives_ok(
  $$delete from public.saved_looks where id = '40000000-0000-0000-0000-0000000000a1'$$,
  'An owner can delete a shared Look'
);
reset role;
select is_empty(
  $$select 1 from public.look_shares where look_id = '40000000-0000-0000-0000-0000000000a1'$$,
  'Deleting a Look deletes its shares'
);

select * from finish();
rollback;
