import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decemberCalendar } from './decemberCalendar.js'

const event = {
  slug: '30-dias-de-ia-en-60-minutos', title: '30 días de IA en 60 minutos',
  event_date: '2026-12-29', start_time: '14:00:00', duration_minutes: 60,
  status: 'published', is_public: true,
  live_link: 'https://meet.google.com/private', private_link_token: 'private',
}

test('La confirmación abre una copia del evento del 29 en horario argentino sin datos privados', () => {
  const calendar = decemberCalendar(event, '2026-12-29')
  const url = new URL(calendar.href)
  assert.equal(url.origin, 'https://calendar.google.com')
  assert.equal(url.searchParams.get('action'), 'TEMPLATE')
  assert.equal(url.searchParams.get('text'), event.title)
  assert.equal(url.searchParams.get('dates'), '20261229T170000Z/20261229T180000Z')
  assert.equal(url.searchParams.get('stz'), 'America/Argentina/Buenos_Aires')
  assert.equal(url.searchParams.get('etz'), 'America/Argentina/Buenos_Aires')
  assert.match(url.searchParams.get('details'), /leandrovelasques\.com\.ar\/evento\/30-dias-de-ia-en-60-minutos$/)
  assert.doesNotMatch(calendar.href, /private|meet\.google\.com|@|%40/)
  assert.equal(calendar.schedule, '14:00 a 15:00 h (Argentina)')
  assert.deepEqual(decemberCalendar(event), calendar)
})

test('La opción se limita a la fecha y al evento publicados', () => {
  for (const change of [{ slug: 'otro' }, { event_date: '2027-01-29' }, { is_public: false },
    { status: 'cancelled' }, { duration_minutes: 0 }, { start_time: null }]) {
    assert.equal(decemberCalendar({ ...event, ...change }), null)
  }
  assert.equal(decemberCalendar(event, '2026-12-28'), null)
  assert.equal(decemberCalendar(null), null)
})
