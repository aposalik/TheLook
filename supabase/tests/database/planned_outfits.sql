begin;

select plan(25);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data, is_anonymous
)
values
  ('00000000-0000-0000-0000-0000000000a1', 'authenticated', 'authenticated', 'plan-a@example.test', '', now(), now(), now(), '{}', '{}', false),
  ('00000000-0000-0000-0000-0000000000b2', 'authenticated', 'authenticated', 'plan-b@example.test', '', now(), now(), now(), '{}', '{}', false)
on conflict (id) do nothing;

insert into public.saved_looks (id, user_id, formula)
values
  ('30000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'Simple'),
  ('30000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000a1', 'Simple'),
  ('30000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2', 'Simple');

insert into public.planned_outfits (id, user_id, look_id, planned_date)
values ('40000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000b2', '30000000-0000-0000-0000-0000000000b1', '2026-12-30');

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

-- Owner
select lives_ok(
  $$insert into public.planned_outfits (id, user_id, look_id, planned_date, occasion, notes, location_label, latitude, longitude, packing_tags)
    values ('40000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1',
      '2026-12-30', 'Akşam yemeği', 'Bring umbrella', 'Istanbul, Türkiye', 41.01, 28.95, array['carry-on', 'şemsiye'])$$,
  'Owner can plan their own look'
);
select lives_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', '2026-12-31')$$,
  'The same look can be planned on another date'
);
select throws_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', '2026-12-30')$$,
  '23505', null, 'The same look cannot be planned twice on one date'
);
select lives_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a2', '2026-12-30')$$,
  'A different look can share the date'
);
select results_eq(
  $$select count(*) from public.planned_outfits$$, $$values (3::bigint)$$,
  'Owner sees only their own plans'
);

-- Validity
select throws_ok(
  $$update public.planned_outfits set latitude = null where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Latitude and longitude are stored together'
);
select throws_ok(
  $$update public.planned_outfits set latitude = 91 where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Latitude is range checked'
);
select throws_ok(
  $$update public.planned_outfits set longitude = -181 where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Longitude is range checked'
);
select throws_ok(
  $$update public.planned_outfits set location_label = null where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Coordinates need a label'
);
select throws_ok(
  $$update public.planned_outfits set packing_tags = (select array_agg('tag' || n) from generate_series(1, 21) n) where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Packing tag count is bounded'
);
select throws_ok(
  $$update public.planned_outfits set packing_tags = array[repeat('x', 41)] where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Packing tag length is bounded'
);
select throws_ok(
  $$update public.planned_outfits set packing_tags = array['ok', null] where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Packing tags cannot be null'
);
select throws_ok(
  $$update public.planned_outfits set occasion = repeat('x', 81) where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Occasion length is bounded'
);
select throws_ok(
  $$update public.planned_outfits set notes = repeat('x', 1001) where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Notes length is bounded'
);
select throws_ok(
  $$update public.planned_outfits set planned_date = 'infinity' where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '23514', null, 'Planned date must be an ordinary day'
);

-- Stranger
select is_empty(
  $$select 1 from public.planned_outfits where user_id = '00000000-0000-0000-0000-0000000000b2'$$,
  'A stranger cannot read plans'
);
select is_empty(
  $$update public.planned_outfits set notes = 'hijacked' where id = '40000000-0000-0000-0000-0000000000b1' returning 1$$,
  'A stranger cannot update plans'
);
select is_empty(
  $$delete from public.planned_outfits where id = '40000000-0000-0000-0000-0000000000b1' returning 1$$,
  'A stranger cannot delete plans'
);
select throws_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000b2', '30000000-0000-0000-0000-0000000000b1', '2027-01-02')$$,
  '42501', null, 'A user cannot plan on behalf of someone else'
);
select throws_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000b1', '2027-01-02')$$,
  '23503', null, 'A user cannot plan someone else''s look'
);
select throws_ok(
  $$update public.planned_outfits set user_id = '00000000-0000-0000-0000-0000000000b2' where id = '40000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'A plan cannot be handed to another user'
);

-- Deleting a look removes its plans
delete from public.saved_looks where id = '30000000-0000-0000-0000-0000000000a1';
select results_eq(
  $$select look_id from public.planned_outfits$$, $$values ('30000000-0000-0000-0000-0000000000a2'::uuid)$$,
  'Deleting a look removes only its plans'
);

-- Anon
reset role;
set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select set_config('request.jwt.claim.role', 'anon', true);
select throws_ok($$select 1 from public.planned_outfits$$, '42501', null, 'Anon cannot read plans');
select throws_ok(
  $$insert into public.planned_outfits (user_id, look_id, planned_date)
    values ('00000000-0000-0000-0000-0000000000b2', '30000000-0000-0000-0000-0000000000b1', '2027-01-02')$$,
  '42501', null, 'Anon cannot insert plans'
);
select throws_ok($$select public.planned_outfit_tags_valid('{}')$$, '42501', null, 'Anon cannot call the tag check');

reset role;
select * from finish();
rollback;
