begin;

create table event_mailing_private.subscription_requests (
  email text primary key,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  requested_at timestamptz not null default statement_timestamp(),
  consent_text text not null
);
alter table event_mailing_private.subscription_requests enable row level security;
revoke all on event_mailing_private.subscription_requests from public, anon, authenticated;
grant select, insert, update, delete on event_mailing_private.subscription_requests to service_role;

-- A request is never an authorization. Only a digest of the expiring link is kept.
create function public.request_event_invitations(p_email text, p_token_hash text, p_consent_text text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
begin
  delete from event_mailing_private.subscription_requests
    where requested_at <= statement_timestamp() - interval '24 hours';

  insert into event_mailing_private.subscription_requests as pending (email, token_hash, consent_text)
  values (lower(btrim(p_email)), p_token_hash, p_consent_text)
  on conflict (email) do update set
    token_hash = excluded.token_hash, requested_at = excluded.requested_at, consent_text = excluded.consent_text
  where pending.requested_at <= statement_timestamp() - interval '5 minutes';
  return found;
end;
$$;

create function public.confirm_event_invitations(p_token_hash text)
returns boolean language plpgsql security invoker set search_path = ''
as $$
declare
  pending event_mailing_private.subscription_requests%rowtype;
begin
  delete from event_mailing_private.subscription_requests
    where token_hash = p_token_hash and requested_at > statement_timestamp() - interval '24 hours'
    returning * into pending;
  if not found then return false; end if;

  -- An old link cannot override a subsequent unsubscribe. A fresh, verified
  -- subscription can, and invalidates the previous unsubscribe link.
  insert into public.event_mailing_permissions as prior
    (email, authorized_at, authorization_source, consent_text)
  values (pending.email, statement_timestamp(), 'Suscripción directa · Confirmación por email', pending.consent_text)
  on conflict (email) do update set
    authorized_at = excluded.authorized_at, authorization_source = excluded.authorization_source,
    consent_text = excluded.consent_text, consent_registration_id = null,
    unsubscribed_at = null, unsubscribe_token = excluded.unsubscribe_token
  where (prior.authorized_at is null and prior.unsubscribed_at is null)
     or prior.unsubscribed_at < pending.requested_at;

  return exists (select 1 from public.event_mailing_permissions
    where email = pending.email and authorized_at is not null and unsubscribed_at is null);
end;
$$;

revoke all on function public.request_event_invitations(text,text,text) from public, anon, authenticated;
revoke all on function public.confirm_event_invitations(text) from public, anon, authenticated;
grant execute on function public.request_event_invitations(text,text,text) to service_role;
grant execute on function public.confirm_event_invitations(text) to service_role;

commit;
