-- Phase 7 safe foundations: private template choice and owner-scoped planning metadata.
-- This migration intentionally adds no calendar/weather integration or public sharing surface.

begin;

alter table public.outfit_documents
  add column if not exists template_id text not null default 'blank',
  add column if not exists planning jsonb not null default '{"occasion":"","date":null,"notes":""}'::jsonb;

alter table public.outfit_documents drop constraint if exists outfit_documents_schema_version_check;
update public.outfit_documents set schema_version = 2 where schema_version = 1;
alter table public.outfit_documents
  add constraint outfit_documents_schema_version_check check (schema_version = 2),
  add constraint outfit_documents_template_id_check check (template_id in ('blank', 'flat-lay', 'editorial', 'packing-board')),
  add constraint outfit_documents_planning_check check (
    jsonb_typeof(planning) = 'object'
    and planning ?& array['occasion', 'date', 'notes']
    and jsonb_typeof(planning->'occasion') = 'string'
    and char_length(planning->>'occasion') <= 80
    and (
      planning->'date' = 'null'::jsonb
      or (
        jsonb_typeof(planning->'date') = 'string'
        and (planning->>'date') ~ '^\d{4}-\d{2}-\d{2}$'
      )
    )
    and jsonb_typeof(planning->'notes') = 'string'
    and char_length(planning->>'notes') <= 1000
  );

drop function if exists public.save_manual_look(uuid, uuid, text, integer, text, jsonb, integer, jsonb, text);
drop function if exists public.save_outfit_document(uuid, text, integer, text, jsonb, integer, text, jsonb);

create function public.save_outfit_document(
  p_document_id uuid,
  p_title text,
  p_schema_version integer,
  p_aspect_ratio text,
  p_background jsonb,
  p_template_id text,
  p_planning jsonb,
  p_expected_revision integer,
  p_status text,
  p_nodes jsonb
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_revision integer;
  v_next_revision integer;
  v_node jsonb;
  v_item_source text;
  v_item_id text;
  v_transform jsonb;
begin
  if v_user_id is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 120 then raise exception 'invalid_title'; end if;
  if p_schema_version <> 2 then raise exception 'invalid_schema_version'; end if;
  if p_aspect_ratio not in ('4:5', '3:4', '1:1', '9:16') then raise exception 'invalid_aspect_ratio'; end if;
  if p_status not in ('draft', 'saved', 'archived') then raise exception 'invalid_status'; end if;
  if jsonb_typeof(p_background) <> 'object' then raise exception 'invalid_background'; end if;
  if p_template_id is null or p_template_id not in ('blank', 'flat-lay', 'editorial', 'packing-board') then raise exception 'invalid_template'; end if;
  if p_planning is null
    or jsonb_typeof(p_planning) <> 'object'
    or not (p_planning ?& array['occasion', 'date', 'notes'])
    or jsonb_typeof(p_planning->'occasion') <> 'string'
    or char_length(p_planning->>'occasion') > 80
    or not (
      p_planning->'date' = 'null'::jsonb
      or (
        jsonb_typeof(p_planning->'date') = 'string'
        and (p_planning->>'date') ~ '^\d{4}-\d{2}-\d{2}$'
      )
    )
    or jsonb_typeof(p_planning->'notes') <> 'string'
    or char_length(p_planning->>'notes') > 1000
  then raise exception 'invalid_planning'; end if;
  if jsonb_typeof(p_nodes) <> 'array' then raise exception 'invalid_nodes'; end if;
  if jsonb_array_length(p_nodes) > 12 then raise exception 'node_limit_exceeded'; end if;
  if p_expected_revision < 0 then raise exception 'invalid_revision'; end if;

  select revision into v_current_revision
  from public.outfit_documents
  where id = p_document_id and user_id = v_user_id
  for update;

  if not found then
    if p_expected_revision <> 0 then raise exception 'revision_conflict'; end if;
    v_next_revision := 1;
    insert into public.outfit_documents (
      id, user_id, title, schema_version, aspect_ratio, background,
      template_id, planning, revision, status
    ) values (
      p_document_id, v_user_id, trim(p_title), p_schema_version, p_aspect_ratio, p_background,
      p_template_id, p_planning, v_next_revision, p_status
    );
  else
    if v_current_revision <> p_expected_revision then raise exception 'revision_conflict'; end if;
    v_next_revision := v_current_revision + 1;
    update public.outfit_documents
    set title = trim(p_title),
        schema_version = p_schema_version,
        aspect_ratio = p_aspect_ratio,
        background = p_background,
        template_id = p_template_id,
        planning = p_planning,
        revision = v_next_revision,
        status = p_status
    where id = p_document_id and user_id = v_user_id;
  end if;

  delete from public.outfit_document_nodes
  where document_id = p_document_id and user_id = v_user_id;

  for v_node in select value from jsonb_array_elements(p_nodes)
  loop
    if jsonb_typeof(v_node) <> 'object' then raise exception 'invalid_node'; end if;
    if jsonb_typeof(v_node->'itemSnapshot') <> 'object' or (v_node->'itemSnapshot') ? 'image' then raise exception 'invalid_item_snapshot'; end if;
    if (v_node->>'wearingRole') not in ('base', 'mid', 'outer', 'bottom', 'shoe', 'accessory') then raise exception 'invalid_wearing_role'; end if;
    if jsonb_typeof(v_node->'x') <> 'number'
      or jsonb_typeof(v_node->'y') <> 'number'
      or jsonb_typeof(v_node->'width') <> 'number'
      or jsonb_typeof(v_node->'height') <> 'number'
      or jsonb_typeof(v_node->'rotation') <> 'number'
      or jsonb_typeof(v_node->'opacity') <> 'number'
      or jsonb_typeof(v_node->'zIndex') <> 'number'
      or jsonb_typeof(v_node->'flipX') <> 'boolean'
      or jsonb_typeof(v_node->'locked') <> 'boolean'
    then raise exception 'invalid_transform'; end if;
    if (v_node->>'x')::numeric not between -0.8 and 0.95
      or (v_node->>'y')::numeric not between -0.8 and 0.95
      or (v_node->>'width')::numeric not between 0.05 and 1.5
      or (v_node->>'height')::numeric not between 0.05 and 1.5
      or (v_node->>'rotation')::numeric not between -180 and 180
      or (v_node->>'opacity')::numeric not between 0 and 1
      or (v_node->>'zIndex')::integer not between 0 and 11
    then raise exception 'transform_out_of_bounds'; end if;

    v_item_source := v_node->>'itemSource';
    v_item_id := v_node->>'itemId';
    if v_item_source = 'user' then
      if not exists (
        select 1 from public.wardrobe_items
        where id = v_item_id::uuid and user_id = v_user_id
      ) then raise exception 'wardrobe_item_not_owned'; end if;
    elsif v_item_source = 'catalog' then
      if v_item_id is null or char_length(v_item_id) not between 1 and 160 then raise exception 'invalid_catalog_item'; end if;
    else
      raise exception 'invalid_item_source';
    end if;

    v_transform := jsonb_build_object(
      'x', (v_node->>'x')::numeric,
      'y', (v_node->>'y')::numeric,
      'width', (v_node->>'width')::numeric,
      'height', (v_node->>'height')::numeric,
      'rotation', (v_node->>'rotation')::numeric,
      'opacity', (v_node->>'opacity')::numeric,
      'flipX', (v_node->>'flipX')::boolean,
      'locked', (v_node->>'locked')::boolean
    );

    insert into public.outfit_document_nodes (
      id, document_id, user_id, wardrobe_item_id, catalog_item_id,
      wearing_role, transform, z_index, item_snapshot
    ) values (
      (v_node->>'id')::uuid,
      p_document_id,
      v_user_id,
      case when v_item_source = 'user' then v_item_id::uuid else null end,
      case when v_item_source = 'catalog' then v_item_id else null end,
      v_node->>'wearingRole',
      v_transform,
      (v_node->>'zIndex')::smallint,
      v_node->'itemSnapshot'
    );
  end loop;

  return v_next_revision;
end;
$$;

create function public.save_manual_look(
  p_look_id uuid,
  p_document_id uuid,
  p_title text,
  p_schema_version integer,
  p_aspect_ratio text,
  p_background jsonb,
  p_template_id text,
  p_planning jsonb,
  p_expected_revision integer,
  p_nodes jsonb,
  p_preview_path text
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_revision integer;
begin
  if v_user_id is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_preview_path is not null and p_preview_path not like v_user_id::text || '/%' then raise exception 'invalid_preview_path'; end if;

  select public.save_outfit_document(
    p_document_id, p_title, p_schema_version, p_aspect_ratio, p_background,
    p_template_id, p_planning, p_expected_revision, 'saved', p_nodes
  ) into v_revision;

  insert into public.saved_looks (
    id, user_id, render_path, stylist_title, formula, cohesion, reason,
    origin, preview_path, outfit_document_id, analysis_status
  ) values (
    p_look_id, v_user_id, null, p_title, 'manual', null, null,
    'manual', p_preview_path, p_document_id, 'pending'
  )
  on conflict (id) do update
  set stylist_title = excluded.stylist_title,
      origin = 'manual',
      preview_path = excluded.preview_path,
      outfit_document_id = excluded.outfit_document_id;

  delete from public.saved_look_items
  where look_id = p_look_id and user_id = v_user_id;

  insert into public.saved_look_items (
    look_id, user_id, wardrobe_item_id, catalog_item_id,
    role, position, item_snapshot
  )
  select
    p_look_id,
    v_user_id,
    node.wardrobe_item_id,
    node.catalog_item_id,
    node.wearing_role,
    node.z_index,
    node.item_snapshot
  from public.outfit_document_nodes node
  where node.document_id = p_document_id and node.user_id = v_user_id
  order by node.z_index;

  return v_revision;
end;
$$;

revoke all on function public.save_outfit_document(uuid, text, integer, text, jsonb, text, jsonb, integer, text, jsonb) from public;
grant execute on function public.save_outfit_document(uuid, text, integer, text, jsonb, text, jsonb, integer, text, jsonb) to authenticated;
revoke all on function public.save_manual_look(uuid, uuid, text, integer, text, jsonb, text, jsonb, integer, jsonb, text) from public;
grant execute on function public.save_manual_look(uuid, uuid, text, integer, text, jsonb, text, jsonb, integer, jsonb, text) to authenticated;

commit;
