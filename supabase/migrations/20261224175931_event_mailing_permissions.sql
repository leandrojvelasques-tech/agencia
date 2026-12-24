begin;

create table public.event_mailing_permissions (
  email text primary key check (email = lower(btrim(email)) and email <> ''),
  authorized_at timestamptz,
  authorization_source text check (char_length(btrim(authorization_source)) between 3 and 300),
  unsubscribed_at timestamptz,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  check ((authorized_at is null) = (authorization_source is null))
);

alter table public.event_mailing_permissions enable row level security;
revoke all on public.event_mailing_permissions from public, anon, authenticated;
grant select, insert, update on public.event_mailing_permissions to service_role;

create table public.event_mailing_deliveries (
  event_id uuid not null references public.events(id) on delete cascade,
  email text not null references public.event_mailing_permissions(email),
  state text not null default 'processing' check (state in ('processing', 'accepted', 'rejected', 'uncertain', 'excluded')),
  created_at timestamptz not null default now(),
  primary key (event_id, email)
);

alter table public.event_mailing_deliveries enable row level security;
revoke all on public.event_mailing_deliveries from public, anon, authenticated;
grant select, insert, update on public.event_mailing_deliveries to service_role;

create view public.event_mailing_registrations with (security_invoker = true) as
select
  r.id,
  r.registered_at,
  lower(btrim(p.email)) as email,
  p.first_name,
  p.last_name,
  coalesce(
    nullif(btrim(r.survey_responses->>'ciudad'), ''),
    nullif(btrim(r.survey_responses->>'Ciudad de residencia'), ''),
    nullif(btrim(r.survey_responses->>'Ciudad'), ''),
    nullif(btrim(r.survey_responses->>'localidad'), '')
  ) as city,
  coalesce(
    nullif(btrim(r.survey_responses->>'profesion_carrera'), ''),
    nullif(btrim(r.survey_responses->>'Carrera'), ''),
    nullif(btrim(r.survey_responses->>'profesion_otro'), ''),
    nullif(btrim(r.survey_responses->>'Profesión/Ocupación'), ''),
    nullif(btrim(r.survey_responses->>'Profesión'), ''),
    nullif(btrim(r.survey_responses->>'profesion'), ''),
    nullif(btrim(r.survey_responses->>'puesto_actual'), '')
  ) as occupation,
  e.id as event_id,
  e.title as event_title,
  e.slug as event_slug,
  e.event_date,
  r.status,
  exists (
    select 1 from public.attendance a
    where a.registration_id = r.id and a.status in ('present', 'late')
  ) as attended
from public.registrations r
join public.participants p on p.id = r.participant_id
join public.events e on e.id = r.event_id
where nullif(btrim(p.email), '') is not null;

revoke all on public.event_mailing_registrations from public, anon, authenticated;
grant select on public.event_mailing_registrations to service_role;

commit;
