begin;

-- A manual contact is independent of both event attendance and consent.
-- Keep the existing email primary key, RLS and service-only access.
alter table public.event_mailing_permissions
  add column manual_added_at timestamptz,
  add column manual_first_name text,
  add column manual_last_name text,
  add column manual_company text,
  add column last_unsubscribe_channel text
    check (last_unsubscribe_channel in ('Enlace personal', 'WhatsApp', 'Correo electrónico', 'Teléfono', 'En persona', 'Otro medio'));

commit;
