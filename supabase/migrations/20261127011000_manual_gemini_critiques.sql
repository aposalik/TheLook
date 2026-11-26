begin;

alter table public.look_analyses
  add column if not exists ai_critique jsonb,
  add column if not exists ai_model_version text;

alter table public.look_analyses
  drop constraint if exists look_analyses_ai_critique_object;
alter table public.look_analyses
  add constraint look_analyses_ai_critique_object
  check (ai_critique is null or jsonb_typeof(ai_critique) = 'object');

commit;
