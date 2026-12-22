alter table public.events add column related_videos jsonb not null default '{"items":[]}'::jsonb
  check (jsonb_typeof(related_videos)='object' and related_videos ? 'items' and jsonb_typeof(related_videos->'items')='array');
notify pgrst, 'reload schema';