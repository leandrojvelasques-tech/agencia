const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const admin = require('../api/admin-mailing')
const unsubscribe = require('../api/mailing-baja')
const { buildContactDirectory, decemberEvent, site } = require('../lib/eventMailing')

test('Baja personal, copia para Gmail y baja desde HTML compartido', async t => {
  const known = 'ana@example.test'
  const subscribed = 'bea@example.test'
  const contacts = new Map([[subscribed, {
    email: subscribed, unsubscribe_token: randomUUID(), authorized_at: '2026-12-24T00:00:00Z',
  }]])
  const deliveries = []
  process.env.VITE_SUPABASE_URL = 'https://fixture.invalid'
  process.env.VITE_SUPABASE_ANON_KEY = 'fixture'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture'
  process.env.BREVO_API_KEY = 'fixture'
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input)
    const body = init.body && JSON.parse(init.body)
    const filter = key => url.searchParams.get(key)?.slice(3)
    if (url.hostname === 'api.brevo.com') {
      deliveries.push(body)
      return new Response(null, { status: 201 })
    }
    if (url.pathname === '/auth/v1/user') return Response.json({
      email: init.headers.Authorization === 'Bearer admin' ? 'info@leandrovelasques.com.ar' : 'other@example.test',
      email_confirmed_at: '2026-12-23',
    })
    if (url.pathname.endsWith('/events')) return Response.json(filter('slug') === decemberEvent ? [{ id: 1 }] : [])
    if (url.pathname.endsWith('/event_mailing_registrations')) return Response.json(filter('email') === known ? [{ id: 1 }] : [])
    assert.ok(url.pathname.endsWith('/event_mailing_permissions'))
    if (init.method === 'POST') {
      assert.deepEqual(body, { email: known })
      contacts.set(known, { email: known, unsubscribe_token: randomUUID() })
      return new Response(null, { status: 204 })
    }
    const match = filter('email') ? contacts.get(filter('email')) :
      [...contacts.values()].find(row => row.unsubscribe_token === filter('unsubscribe_token'))
    if (!match || (match.unsubscribed_at && url.searchParams.get('unsubscribed_at') === 'is.null')) return Response.json([])
    if (init.method === 'PATCH') {
      assert.deepEqual(Object.keys(body).sort(), ['last_unsubscribe_channel', 'unsubscribed_at'])
      assert.equal(body.last_unsubscribe_channel, 'Enlace personal')
      Object.assign(match, body)
    }
    return Response.json([match])
  })
  const call = (handler, body, role = 'admin', method = 'POST') => handler({
    method, body, headers: { authorization: 'Bearer ' + role, 'content-type': 'application/json', 'x-real-ip': '127.0.0.2' },
  }, {
    setHeader() {}, status(code) { this.code = code; return this },
    json(data) { return { code: this.code, data } },
  })
  const copy = (email, role) => call(admin, { action: 'copy-invitation', email }, role)
  assert.equal((await copy(known, 'other')).code, 403)
  assert.equal((await copy('nobody@example.test')).code, 409)
  assert.equal(contacts.size, 1)
  const invitation = (await copy(known)).data.html
  const token = contacts.get(known).unsubscribe_token
  assert.ok(invitation.includes(site + '/mailing/baja#' + token + '"'))
  assert.ok(invitation.includes(site + '/mailing/suscripcion"'))
  assert.ok(!invitation.includes(known) && !invitation.includes('respondeme con'))
  assert.equal(contacts.get(known).authorized_at, undefined)
  assert.equal(deliveries.length, 0)
  assert.equal((await call(unsubscribe, { token }, '', 'GET')).code, 405)
  assert.equal(contacts.get(known).unsubscribed_at, undefined)
  assert.equal((await call(unsubscribe, { token })).data.receipt, 'sent')
  const timestamp = contacts.get(known).unsubscribed_at
  assert.ok(timestamp)
  assert.equal((await call(unsubscribe, { token })).data.receipt, 'already_unsubscribed')
  assert.equal(contacts.get(known).unsubscribed_at, timestamp)
  assert.equal((await copy(known)).code, 409)
  assert.equal(deliveries.length, 1)
  assert.deepEqual(deliveries[0].to, [{ email: known }])
  const fromShared = email => call(unsubscribe, { action: 'request', email }, '')
  const sent = await fromShared(subscribed.toUpperCase())
  assert.deepEqual(sent, { code: 200, data: { requested: true } })
  assert.deepEqual(await fromShared(subscribed), sent)
  assert.deepEqual(await fromShared('nobody@example.test'), sent)
  assert.deepEqual(await fromShared(known), sent)
  assert.equal(deliveries.length, 2)
  assert.deepEqual(deliveries[1].to, [{ email: subscribed }])
  const nextToken = contacts.get(subscribed).unsubscribe_token
  assert.notEqual(nextToken, token)
  assert.ok(deliveries[1].htmlContent.includes(site + '/mailing/baja#' + nextToken))
  assert.equal(contacts.get(subscribed).unsubscribed_at, undefined)
  assert.equal((await call(unsubscribe, { token: nextToken })).data.receipt, 'sent')
  const directory = buildContactDirectory([], [...contacts.values()])
  assert.equal(directory.length, 2)
  assert.ok(directory.every(row => row.permission === 'unsubscribed' && row.unsubscribedAt))
  assert.ok(directory.every(row => row.unsubscribeChannel === 'Enlace personal'))
})

test('Un contacto manual no concede permiso y la baja conserva la primera decisión', async t => {
  const email = 'ana@example.test'
  const row = { email, manual_first_name: 'Ana', manual_last_name: 'Ríos', manual_company: 'Organización', manual_added_at: '2026-12-23' }
  const contacts = () => buildContactDirectory([], [row])
  assert.equal(contacts()[0].permission, 'unknown')
  assert.equal(contacts()[0].company, 'Organización')
  assert.equal(contacts()[0].manual, true)
  assert.deepEqual(contacts()[0].events, [])
  const merged = buildContactDirectory([{ email: 'ANA@example.test', event_id: '1' }], [row])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].firstName, 'Ana')
  assert.equal(merged[0].events.length, 1)
  process.env.VITE_SUPABASE_URL = 'https://fixture.invalid'
  process.env.VITE_SUPABASE_ANON_KEY = 'fixture'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture'
  let messages = 0
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input)
    if (url.hostname === 'api.brevo.com') messages++
    if (url.pathname === '/auth/v1/user') return Response.json({
      email: init.headers.Authorization === 'Bearer admin' ? 'info@leandrovelasques.com.ar' : 'other@example.test',
      email_confirmed_at: '2026-12-23',
    })
    assert.ok(url.pathname.endsWith('/event_mailing_permissions'))
    assert.equal(url.searchParams.get('email'), 'eq.' + email)
    if (init.method === 'PATCH') {
      assert.equal(url.searchParams.get('unsubscribed_at'), 'is.null')
      if (row.unsubscribed_at) return Response.json([])
      Object.assign(row, JSON.parse(init.body))
    }
    return Response.json([row])
  })
  const update = (channel, role = 'admin', action = 'manual-unsubscribe') => admin({
    method: 'POST', headers: { authorization: 'Bearer ' + role }, body: { action, email: ' Ana@Example.test ', channel },
  }, {
    setHeader() {}, status(code) { this.code = code; return this },
    json(data) { return { code: this.code, data } },
  })
  assert.equal((await update('WhatsApp', 'other')).code, 403)
  assert.equal((await update('Enlace personal')).code, 400)
  assert.equal((await update('WhatsApp', 'admin', 'wrong-action')).code, 400)
  assert.equal(contacts()[0].permission, 'unknown')
  const result = await update('WhatsApp')
  assert.equal(result.code, 200)
  assert.equal(result.data.permission, 'unsubscribed')
  assert.equal((await update('Teléfono')).code, 409)
  assert.equal(contacts()[0].unsubscribeChannel, 'WhatsApp')
  assert.ok(contacts()[0].unsubscribedAt)
  assert.equal(contacts()[0].authorizedAt, null)
  assert.equal(messages, 0)
})
