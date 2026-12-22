alter table public.events
  add column registration_inline boolean not null default false,
  add column registration_location boolean not null default false;
notify pgrst, 'reload schema';
