-- Frozen outfit previews used by public links and boards.
-- The bucket is private and intentionally has no client policies: only server
-- routes that have already authorised a share token or board member may read it.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('shared-previews', 'shared-previews', false, 10000000, array['image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

commit;
