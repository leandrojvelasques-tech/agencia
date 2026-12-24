begin;

-- Historical inscriptions have no opt-in. Only a new self-registration can grant it.
alter table public.registrations add column mailing_opt_in boolean not null default false;
alter table public.event_mailing_permissions
  add column consent_text text,
  add column consent_registration_id uuid;

create schema event_mailing_private;
revoke all on schema event_mailing_private from public, anon, authenticated;
grant usage on schema event_mailing_private to service_role;

create function event_mailing_private.record_consent(registration_id uuid)
returns text language plpgsql security invoker set search_path = ''
as $$
declare
  wording constant text := 'Quiero recibir por email invitaciones a próximos eventos del Lic. Leandro Velasques.';
begin
  insert into public.event_mailing_permissions as permission
    (email, authorized_at, authorization_source, consent_text, consent_registration_id)
  select lower(btrim(p.email)), statement_timestamp(), 'Inscripción a ' || left(e.title, 250), wording, r.id
  from public.registrations r
  join public.participants p on p.id = r.participant_id
  join public.events e on e.id = r.event_id
  where r.id = registration_id
    and r.source = 'self_registration' and r.parent_registration_id is null
    and r.status in ('registered', 'confirmed')
    and e.status in ('published', 'in_progress') and e.registrations_open is not false
    and length(btrim(p.email)) <= 254
    and btrim(p.email) ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  on conflict (email) do update set
    authorized_at = excluded.authorized_at,
    authorization_source = excluded.authorization_source,
    consent_text = excluded.consent_text,
    consent_registration_id = excluded.consent_registration_id
  where permission.unsubscribed_at is null and permission.authorized_at is null;
  return wording;
end;
$$;
revoke all on function event_mailing_private.record_consent(uuid) from public, anon, authenticated;
grant execute on function event_mailing_private.record_consent(uuid) to service_role;

-- Anonymous registration must not give the browser access to permissions or unsubscribe tokens.
create function event_mailing_private.on_registration()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if current_setting('role') = 'authenticated' and auth.uid() is null then
    raise insufficient_privilege;
  end if;
  perform event_mailing_private.record_consent(new.id);
  return new;
end;
$$;
revoke all on function event_mailing_private.on_registration() from public, anon, authenticated;

create trigger capture_event_mailing_consent
after insert on public.registrations
for each row when (new.mailing_opt_in is true)
execute function event_mailing_private.on_registration();

-- This workshop registers through its own transaction. Keep the original RPC available
-- for older forms, which asked only about workshop news.
create function public.register_november_workshop_with_mailing(p_participant jsonb, p_answers jsonb, p_private jsonb)
returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  result jsonb;
  new_id uuid;
  wording text;
begin
  result := public.register_november_workshop(p_participant, p_answers, p_private);
  if result->'success' = 'true'::jsonb and p_private->'newsletter_opt_in' = 'true'::jsonb then
    new_id := (result #>> '{registration,id}')::uuid;
    wording := event_mailing_private.record_consent(new_id);
    update public.workshop_registration_private
      set newsletter_consent_text = wording
      where registration_id = new_id and newsletter_opt_in;
  end if;
  return result;
end;
$$;
revoke all on function public.register_november_workshop_with_mailing(jsonb,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.register_november_workshop_with_mailing(jsonb,jsonb,jsonb) to service_role;

commit;
