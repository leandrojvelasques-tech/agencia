const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { PGlite } = require('@electric-sql/pglite')
const subscribe = require('../api/mailing-suscripcion')
const { buildContactDirectory, sendInvitation } = require('../lib/eventMailing')

test('La suscripción directa requiere confirmar el email y funciona sin inscripciones', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role service_role bypassrls;
    create role anon;
    create role authenticated;
    create schema event_mailing_private;
    grant usage on schema event_mailing_private to service_role;
    create table events (id uuid primary key, title text, slug text, event_date date);
    create table participants (id int primary key, first_name text, last_name text, email text);
    create table registrations (id uuid, event_id uuid, participant_id int, status text, registered_at timestamptz, survey_responses jsonb);
    create table attendance (registration_id uuid, status text);
  `)
  const migration = name => readFileSync(join(__dirname, '../supabase/migrations', name), 'utf8')
  await db.exec(migration('20261224175931_event_mailing_permissions.sql'))
  await db.exec('alter table event_mailing_permissions add column consent_text text, add column consent_registration_id uuid')
  await db.exec(migration('20261224192259_standalone_event_mailing_consent.sql'))
  await db.exec(migration('20261224195455_mailing_manual_contacts_and_opt_out.sql'))
  await db.exec(migration('20261224210523_home_event_subscription_names.sql'))
  // Links issued by the previous version must keep their original scope.
  const legacyDirect = 'a'.repeat(64)
  const legacyHome = 'online-' + 'b'.repeat(64)
  const digest = token => require('node:crypto').createHash('sha256').update(token).digest('hex')
  await db.query("select request_event_invitations('old@example.test', $1, 'Eventos')", [digest(legacyDirect)])
  await db.query("select request_named_event_invitations('old-home@example.test', $1, 'Eventos online', 'Sol', 'Paz')", [digest(legacyHome)])
  await db.exec(migration('20261229205000_direct_subscription_names.sql'))
  await db.exec('set role anon')
  await assert.rejects(db.query("select public.request_named_event_invitations('a','b','c','d','e',false)"), { code: '42501' })
  await assert.rejects(db.query("select public.confirm_event_invitations('anything')"), { code: '42501' })
  await assert.rejects(db.query("select public.request_named_event_invitations('a','b','c','d','e')"), { code: '42501' })
  await db.exec('set role service_role')
  const delivered = []
  process.env.VITE_SUPABASE_URL = 'https://fixture.invalid'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture'
  process.env.BREVO_API_KEY = 'fixture'
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const body = JSON.parse(options.body)
    if (url === 'https://api.brevo.com/v3/smtp/email') {
      delivered.push(body)
      return new Response(null, { status: 201 })
    }
    const rpc = url.pathname.split('/').pop()
    assert.ok(['request_event_invitations', 'request_named_event_invitations', 'confirm_event_invitations'].includes(rpc))
    const params = Object.keys(body).map((name, i) => name + ' => $' + (i+1))
    const result = await db.query('select public.' + rpc + '(' + params.join(',') + ') as ok', Object.values(body))
    return Response.json(result.rows[0].ok)
  })
  const send = (body, method = 'POST') => subscribe({
    body, method, headers: { 'content-type': 'application/json', 'x-real-ip': body.origin === 'home' ? '127.0.0.2' : '127.0.0.1' },
  }, {
    setHeader() {}, status(code) { this.code = code; return this },
    json(data) { return { code: this.code, data } },
  })
  const getDirectory = async () => {
    const permissions = (await db.query('select * from event_mailing_permissions')).rows
    return buildContactDirectory([], permissions)
  }
  const direct = { action: 'request', origin: 'direct', firstName: ' Ana ', lastName: ' Del  Río ', email: ' Ana@Example.test ' }
  const request = () => send(direct)
  const confirm = token => send({ action: 'confirm', token })
  const latest = () => delivered.at(-1).htmlContent.match(/suscripcion#([a-f0-9]{64})/)[1]

  for (const invalid of [{firstName:undefined}, {lastName:' '}, {firstName:'<b>Sol</b>'}, {lastName:'x'.repeat(81)}, {origin:'other'}]) {
    assert.equal((await send({ ...direct, ...invalid })).code, 400)
  }
  assert.equal((await send({ action:'request', email:'ana@example.test' })).code, 400)
  assert.equal(delivered.length, 0)
  assert.equal((await request()).code, 200)
  assert.equal((await request()).code, 200)
  assert.equal(delivered.length, 1)
  assert.deepEqual(delivered[0].to, [{ email: 'ana@example.test' }])
  assert.deepEqual(await getDirectory(), [])
  const token = latest()
  assert.equal((await send({ token, action: 'confirm' }, 'GET')).code, 405)
  assert.equal((await confirm('0'.repeat(64))).code, 410)
  const results = await Promise.all([confirm(token), confirm(token)])
  assert.deepEqual(results.map(r => r.code).sort(), [200, 410])
  const [contact] = await getDirectory()
  assert.equal(contact.permission, 'authorized')
  assert.ok(contact.authorizedAt && contact.consentText && contact.permissionSource)
  assert.deepEqual(contact.events, [])
  assert.equal(contact.guest, false)
  assert.equal(contact.firstName, 'Ana')
  assert.equal(contact.lastName, 'Del Río')
  assert.equal(contact.onlineOnly, false)
  assert.match(contact.permissionSource, /Suscripción directa/)
  assert.doesNotMatch(contact.consentText, /online/)
  assert.doesNotMatch(delivered[0].htmlContent, /eventos online/)
  assert.doesNotMatch(delivered[0].textContent, /eventos online/)
  const merged = buildContactDirectory([{ email: 'ANA@example.test', first_name: 'Ana', event_id: 'old' }],
    (await db.query('select * from event_mailing_permissions')).rows)
  assert.equal(merged.length, 1)
  assert.equal(merged[0].firstName, 'Ana')
  assert.equal(merged[0].permission, 'authorized')

  await request()
  await db.exec("update event_mailing_private.subscription_requests set requested_at = now() - interval '25 hours' where email = 'ana@example.test'")
  assert.equal((await confirm(latest())).code, 410)
  await request()
  await db.exec('update event_mailing_permissions set unsubscribed_at = now()')
  assert.equal((await confirm(latest())).code, 410)
  assert.equal((await getDirectory())[0].permission, 'unsubscribed')
  await db.exec("update event_mailing_permissions set unsubscribed_at = now() - interval '1 hour'")
  await request()
  assert.equal((await confirm(latest())).code, 200)
  assert.equal((await getDirectory())[0].permission, 'authorized')
  const banner = { action: 'request', origin: 'home', firstName: ' María  Luz ', lastName: " O'Neill ", email: ' LUZ@example.test ' }
  for (const bad of [{firstName:'  '}, {lastName:'x'.repeat(81)}, {firstName:'<b>A</b>'}, {email:'a@b'}]) {
    assert.equal((await send({ ...banner, ...bad })).code, 400)
  }
  const before = delivered.length
  assert.equal((await send(banner)).code, 200)
  assert.equal((await send(banner)).code, 200)
  assert.equal(delivered.length, before + 1)
  assert.deepEqual(delivered.at(-1).to, [{email:'luz@example.test'}])
  const onlineToken = () => delivered.at(-1).htmlContent.match(/suscripcion#(online-[a-f0-9]{64})/)[1]
  const link = onlineToken()
  const subscriber = async () => (await getDirectory()).find(c => c.email === 'luz@example.test')
  assert.equal(await subscriber(), undefined)
  assert.equal((await confirm(link.slice(7))).code, 410)
  assert.equal((await confirm(link)).code, 200)
  assert.equal((await confirm(link)).code, 410)
  const saved = await subscriber()
  assert.equal(saved.permission, 'authorized')
  assert.equal(saved.onlineOnly, true)
  assert.deepEqual(saved.events, [])
  assert.equal(saved.firstName, 'María Luz')
  assert.equal(saved.lastName, "O'Neill")
  assert.match(saved.permissionSource, /Página principal/)
  assert.match(saved.consentText, /eventos online/)
  assert.ok(saved.authorizedAt)
  assert.equal((await getDirectory()).length, 2)
  await send(banner)
  await db.exec("update event_mailing_permissions set unsubscribed_at = now() where email = 'luz@example.test'")
  assert.equal((await confirm(onlineToken())).code, 410)
  assert.equal((await subscriber()).permission, 'unsubscribed')
  await db.exec("insert into event_mailing_permissions(email, manual_added_at, manual_first_name) values ('known@example.test', now(), 'María')")
  await send({ ...banner, email:'known@example.test' })
  assert.equal((await confirm(onlineToken())).code, 200)
  const known = (await getDirectory()).filter(c => c.email === 'known@example.test')
  assert.equal(known.length, 1)
  assert.equal(known[0].permission, 'authorized')
  assert.equal(known[0].firstName, 'María')
  assert.equal(known[0].lastName, "O'Neill")
  assert.equal((await confirm(legacyDirect)).code, 200)
  assert.equal((await confirm(legacyHome)).code, 200)
  const directory = await getDirectory()
  const oldHome = directory.find(c => c.email === 'old-home@example.test')
  assert.equal(oldHome.onlineOnly, true)
  assert.equal(oldHome.firstName, 'Sol')
  assert.equal(directory.find(c => c.email === 'old@example.test').onlineOnly, false)
  // Reconfirming on the standalone page may fill in a name, never widen existing consent.
  await send({ ...direct, email: oldHome.email, firstName: 'Sol María' })
  assert.equal((await confirm(latest())).code, 200)
  const refreshed = (await getDirectory()).filter(c => c.email === oldHome.email)
  assert.equal(refreshed.length, 1)
  assert.equal(refreshed[0].firstName, 'Sol María')
  assert.equal(refreshed[0].onlineOnly, true)
  await db.exec('reset role')
  assert.equal((await db.query('select * from registrations')).rows.length, 0)
})

test('Un evento solo presencial excluye suscriptores online antes de reservar el envío', async t => {
  process.env.VITE_SUPABASE_URL = 'https://fixture.invalid'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture'
  let filter
  t.mock.method(globalThis, 'fetch', async url => {
    assert.ok(url.pathname.endsWith('/event_mailing_permissions'))
    filter = url.searchParams.get('online_only')
    return Response.json([])
  })
  for (const capacity of [0, null, 50]) {
    assert.equal(await sendInvitation({max_capacity_virtual:capacity}, 'luz@example.test'), 'excluded')
    assert.equal(filter, capacity === 0 ? 'eq.false' : null)
  }
})
