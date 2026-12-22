alter table public.events add column home_banner_url text;
notify pgrst, 'reload schema';
