begin;

-- La portada solo ofrece invitaciones online. El formulario independiente
-- ofrece todas las modalidades. Ambos recopilan nombre y apellido.
alter table event_mailing_private.subscription_requests
  add column online_only boolean not null default false;

-- Respetar el consentimiento de los enlaces ya enviados antes del cambio.
update event_mailing_private.subscription_requests
  set online_only = true where first_name is not null;

create function public.request_named_event_invitations(
  p_email text, p_token_hash text, p_consent_text text, p_first_name text, p_last_name text, p_online_only boolean
) returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  delete from event_mailing_private.subscription_requests
    where requested_at <= statement_timestamp() - interval '24 hours';
  insert into event_mailing_private.subscription_requests as pending
    (email, token_hash, consent_text, first_name, last_name, online_only)
  values (lower(btrim(p_email)), p_token_hash, p_consent_text, btrim(p_first_name), btrim(p_last_name), p_online_only)
  on conflict (email) do update set
    token_hash = excluded.token_hash, requested_at = excluded.requested_at, consent_text = excluded.consent_text,
    first_name = excluded.first_name, last_name = excluded.last_name,
    online_only = excluded.online_only
  where pending.requested_at <= statement_timestamp() - interval '5 minutes';
  return found;
end;
$$;

-- El servidor anterior y las solicitudes sin nombre aún usan la firma de cinco parámetros.
create or replace function public.request_named_event_invitations(
  p_email text, p_token_hash text, p_consent_text text, p_first_name text, p_last_name text
) returns boolean language sql security invoker set search_path = ''
as $$
  select public.request_named_event_invitations(
    p_email, p_token_hash, p_consent_text, p_first_name, p_last_name, p_first_name is not null
  );
$$;

create or replace function public.confirm_event_invitations(p_token_hash text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  pending event_mailing_private.subscription_requests%rowtype;
begin
  delete from event_mailing_private.subscription_requests
    where token_hash = p_token_hash and requested_at > statement_timestamp() - interval '24 hours'
    returning * into pending;
  if not found then return false; end if;

  insert into public.event_mailing_permissions as prior
    (email, authorized_at, authorization_source, consent_text, subscriber_first_name, subscriber_last_name, online_only)
  values (pending.email, statement_timestamp(),
    case when not pending.online_only then 'Suscripción directa · Confirmación por email'
      else 'Página principal · Confirmación por email' end,
    pending.consent_text, pending.first_name, pending.last_name, pending.online_only)
  on conflict (email) do update set
    authorized_at = excluded.authorized_at, authorization_source = excluded.authorization_source,
    consent_text = excluded.consent_text, consent_registration_id = null, online_only = excluded.online_only,
    subscriber_first_name = coalesce(excluded.subscriber_first_name, prior.subscriber_first_name),
    subscriber_last_name = coalesce(excluded.subscriber_last_name, prior.subscriber_last_name),
    unsubscribed_at = null, last_unsubscribe_channel = null, unsubscribe_token = excluded.unsubscribe_token
  where (prior.authorized_at is null and prior.unsubscribed_at is null)
     or prior.unsubscribed_at < pending.requested_at;

  -- Do not reset an existing authorization or reactivate a more recent opt-out.
  if not found and pending.first_name is not null then
    update public.event_mailing_permissions
      set subscriber_first_name = pending.first_name, subscriber_last_name = pending.last_name
      where email = pending.email and authorized_at is not null and unsubscribed_at is null;
  end if;
  return exists (select 1 from public.event_mailing_permissions
    where email = pending.email and authorized_at is not null and unsubscribed_at is null);
end;
$$;

revoke all on function public.request_named_event_invitations(text,text,text,text,text,boolean) from public, anon, authenticated;
grant execute on function public.request_named_event_invitations(text,text,text,text,text,boolean) to service_role;

commit;
