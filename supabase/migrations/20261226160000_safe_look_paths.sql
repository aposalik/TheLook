-- saved_looks is writable by its owner, and the original checks only compared the
-- path prefix, so "<uid>/../../avatars/<other user>/file.jpg" was accepted and could
-- later be used by a service-role storage request.
-- NOT VALID: enforced for every new write without failing on historical rows.

begin;

alter table public.saved_looks drop constraint if exists saved_looks_preview_path_safe;
alter table public.saved_looks add constraint saved_looks_preview_path_safe
  check (preview_path is null or preview_path ~ ('^' || user_id::text || '/[A-Za-z0-9_-]+\.webp$')) not valid;

alter table public.saved_looks drop constraint if exists saved_looks_render_path_safe;
alter table public.saved_looks add constraint saved_looks_render_path_safe
  check (render_path is null or render_path ~ ('^' || user_id::text || '/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$')) not valid;

commit;
