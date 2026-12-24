const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const { buildContactDirectory } = require('../lib/eventMailing')

test('Solo una inscripción propia con aceptación explícita habilita invitaciones y respeta las bajas', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table events (
      id uuid primary key default gen_random_uuid(), title text, slug text, event_date date,
      status text default 'published', registrations_open boolean default true
    );
    create table participants (id int primary key, first_name text, last_name text, email text);
    create table registrations (
      id uuid primary key default gen_random_uuid(), event_id uuid, participant_id int,
      registered_at timestamptz default now(), survey_responses jsonb, status text default 'confirmed',
      source text default 'self_registration', parent_registration_id uuid
    );
    create table attendance (registration_id uuid, status text);
    create table workshop_registration_private (
      registration_id uuid, newsletter_opt_in boolean, newsletter_consent_text text
    );
    grant insert on registrations to anon;
    grant select, insert, update on all tables in schema public to service_role;
    insert into events(title, slug, event_date) values ('Encuentro de prueba', 'encuentro', current_date);
    insert into participants values
      (1, 'Ana', 'Prueba', ' ANA@example.test '), (2, 'Luis', 'Prueba', 'luis@example.test'),
      (3, 'Otra', 'Prueba', 'otra@example.test');
    insert into registrations(event_id, participant_id) select id, 1 from events;
    create function public.register_november_workshop(jsonb, jsonb, jsonb) returns jsonb
      language plpgsql as $$
      declare created_id uuid;
      begin
        insert into public.registrations(event_id, participant_id) select id, 3 from public.events returning id into created_id;
        insert into public.workshop_registration_private values (created_id, true, 'Texto anterior');
        return jsonb_build_object('success', true, 'registration', jsonb_build_object('id', created_id));
      end;
      $$;
  `)
  for (const file of ['20261224175931_event_mailing_permissions.sql', '20261224184216_event_registration_mailing_opt_in.sql']) {
    await db.exec(readFileSync(join(__dirname, '../supabase/migrations', file), 'utf8'))
  }
  const permissions = async () => (await db.query('select * from event_mailing_permissions order by email')).rows
  assert.deepEqual(await permissions(), [])
  const eventId = (await db.query('select id from events')).rows[0].id
  await db.exec(`
    set role anon;
    insert into registrations(event_id, participant_id, mailing_opt_in, source, parent_registration_id) values
      ('${eventId}', 2, false, 'self_registration', null),
      ('${eventId}', 2, true, 'manual', null),
      ('${eventId}', 2, true, 'self_registration', gen_random_uuid());
    reset role;
  `)
  assert.deepEqual(await permissions(), [])
  await db.exec(`
    set role anon;
    insert into registrations(event_id, participant_id, mailing_opt_in) values ('${eventId}', 1, true);
    reset role;
  `)
  const [consent] = await permissions()
  assert.equal(consent.email, 'ana@example.test')
  assert.ok(consent.authorized_at && consent.consent_registration_id)
  assert.equal(consent.authorization_source, 'Inscripción a Encuentro de prueba')
  const checkbox = readFileSync(join(__dirname, '../eventos-app/src/components/EventMailingOptIn.jsx'), 'utf8')
  assert.ok(checkbox.includes(consent.consent_text))
  const contacts = (await db.query('select * from event_mailing_registrations')).rows
  assert.equal(buildContactDirectory(contacts, [consent]).find(contact => contact.email === consent.email).permission, 'authorized')
  await db.exec(`
    update registrations set mailing_opt_in = true where participant_id = 2;
    insert into registrations(event_id, participant_id) select id, 1 from events;
  `)
  assert.deepEqual(await permissions(), [consent])
  await db.exec(`
    update event_mailing_permissions set unsubscribed_at = now();
    insert into registrations(event_id, participant_id, mailing_opt_in) select id, 1, true from events;
  `)
  const [revoked] = await permissions()
  assert.ok(revoked.unsubscribed_at)
  assert.equal(revoked.consent_registration_id, consent.consent_registration_id)
  assert.equal(buildContactDirectory(contacts, [revoked]).find(contact => contact.email === consent.email).permission, 'unsubscribed')
  await db.exec(`
    set role service_role;
    select public.register_november_workshop_with_mailing('{}','{}','{"newsletter_opt_in":true}');
    reset role;
  `)
  assert.equal((await permissions()).length, 2)
  assert.equal((await db.query('select newsletter_consent_text from workshop_registration_private')).rows[0].newsletter_consent_text, consent.consent_text)
  await db.exec('set role anon')
  await assert.rejects(db.query('select * from event_mailing_permissions'), { code: '42501' })
  await assert.rejects(db.query("select public.register_november_workshop_with_mailing('{}','{}','{}')"), { code: '42501' })
})
