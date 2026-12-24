const { getBearerToken } = require('../api/admin-auth')

const sender = { email: 'info@leandrovelasques.com.ar', name: 'Lic. Leandro Velasques' }
const decemberEvent = '30-dias-de-ia-en-60-minutos'
const emailPattern = /^(?=.{3,254}$)[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

async function verifyMailingAdmin(req) {
  const token = getBearerToken(req)
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_ANON_KEY
  if (!token || !url || !key) return false
  const response = await fetch(new URL('/auth/v1/user', url), {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) return false
  const user = await response.json()
  return Boolean(user.email_confirmed_at) && normalizeEmail(user.email) === sender.email
}

async function mailingRest(resource, params, options = {}) {
  const url = new URL(`/rest/v1/${resource}`, process.env.VITE_SUPABASE_URL)
  url.search = new URLSearchParams(params)
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) throw new Error('Falta la configuración de la base de mailing.')
  const response = await fetch(url, {
    ...options,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    signal: AbortSignal.timeout(12000),
  })
  if (!response.ok) throw new Error(`Consulta de mailing rechazada (${response.status}).`)
  return response.status === 204 ? null : response.json()
}

async function mailingRows(resource, params) {
  const rows = []
  const pageSize = 250
  for (let offset = 0; ; offset += pageSize) {
    const page = await mailingRest(resource, { ...params, offset, limit: pageSize })
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

function buildContactDirectory(registrations, permissions) {
  const contacts = new Map()
  const permissionByEmail = new Map(permissions.map(row => [row.email, row]))

  function contactFor(email) {
    let contact = contacts.get(email)
    if (!contact) {
      const permission = permissionByEmail.get(email)
      contact = {
        email, firstName: permission?.manual_first_name || permission?.subscriber_first_name || '',
        lastName: permission?.manual_last_name || permission?.subscriber_last_name || '',
        onlineOnly: Boolean(permission?.online_only),
        company: permission?.manual_company || '', manual: Boolean(permission?.manual_added_at),
        city: '', occupation: '', events: [],
        permission: permission?.unsubscribed_at ? 'unsubscribed' : permission?.authorized_at ? 'authorized' : 'unknown',
        permissionSource: permission?.authorization_source || '',
        authorizedAt: permission?.authorized_at || null,
        unsubscribedAt: permission?.unsubscribed_at || null,
        unsubscribeChannel: permission?.unsubscribed_at ? permission.last_unsubscribe_channel || 'Enlace personal' : '',
        consentText: permission?.consent_text || '',
      }
      contacts.set(email, contact)
    }
    return contact
  }

  for (const row of registrations) {
    const email = normalizeEmail(row.email)
    if (!emailPattern.test(email)) continue
    const contact = contactFor(email)
    contact.firstName ||= row.first_name?.trim() || ''
    contact.lastName ||= row.last_name?.trim() || ''
    contact.city ||= row.city || ''
    contact.occupation ||= row.occupation || ''
    const eventStatus = row.attended ? 'attended' : row.status === 'cancelled' ? 'cancelled' : 'registered'
    const existing = contact.events.find(event => event.id === row.event_id)
    if (existing) {
      if (eventStatus === 'attended' || existing.status === 'cancelled') existing.status = eventStatus
    } else {
      contact.events.push({
        id: row.event_id, title: row.event_title, slug: row.event_slug,
        date: row.event_date, status: eventStatus,
      })
    }
  }
  for (const row of permissions) {
    if ((row.manual_added_at || row.authorized_at || row.unsubscribed_at) && emailPattern.test(row.email)) contactFor(row.email)
  }
  return [...contacts.values()].map(contact => ({
    ...contact,
    guest: contact.events.some(event => event.slug === decemberEvent && event.status !== 'cancelled'),
    events: contact.events.sort((a, b) => (b.date || '').localeCompare(a.date || '')),
  })).sort((a, b) => Number(b.guest) - Number(a.guest)
    || (a.lastName || '').localeCompare(b.lastName || '', 'es')
    || (a.firstName || '').localeCompare(b.firstName || '', 'es')
    || a.email.localeCompare(b.email))
}

async function sendBrevoMessage(payload) {
  const key = process.env.BREVO_API_KEY
  if (!key) throw new Error('Brevo no está configurado.')
  return fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ sender, ...payload }),
    signal: AbortSignal.timeout(8000),
  })
}

async function sendUnsubscribeReceipt(email) {
  const response = await sendBrevoMessage({
    to: [{ email }], subject: 'Confirmación de baja de invitaciones',
    textContent: 'Confirmamos tu baja de la lista de invitaciones del Lic. Leandro Velasques. Tu correo queda excluido de las próximas invitaciones.',
  })
  return response.ok
}

const site = 'https://www.leandrovelasques.com.ar'
const sendingEnabled = () => process.env.EVENT_MAILING_ENABLED === 'true' && Boolean(process.env.BREVO_API_KEY)

// Only send this URL to the owner of the email or to the authenticated administrator.
async function personalUnsubscribeLink(email) {
  const filter = { email: `eq.${email}`, select: 'unsubscribe_token,unsubscribed_at' }
  let [row] = await mailingRest('event_mailing_permissions', filter)
  if (!row) {
    const [registration] = await mailingRest('event_mailing_registrations', {
      email: `eq.${email}`, select: 'id', limit: 1,
    })
    if (!registration) return null
    // Giving an existing contact a private link never grants permission to send invitations.
    await mailingRest('event_mailing_permissions', { on_conflict: 'email' }, {
      method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
      body: JSON.stringify({ email }),
    })
    row = (await mailingRest('event_mailing_permissions', filter))[0]
  }
  if (!row?.unsubscribe_token || row.unsubscribed_at) return null
  return `${site}/mailing/baja#${row.unsubscribe_token}`
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

async function sendInvitation(event, email, subject, message) {
  const eligible = { email: `eq.${email}`, authorized_at: 'not.is.null', unsubscribed_at: 'is.null', select: 'unsubscribe_token' }
  if (event.max_capacity_virtual === 0) eligible.online_only = 'eq.false'
  const [initial] = await mailingRest('event_mailing_permissions', eligible)
  if (!initial) return 'excluded'

  const key = { event_id: `eq.${event.id}`, email: `eq.${email}` }
  const [claim] = await mailingRest('event_mailing_deliveries', { on_conflict: 'event_id,email' }, {
    method: 'POST',
    headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
    body: JSON.stringify({ event_id: event.id, email }),
  })
  if (!claim) {
    // Only a definite rejection is safe to retry. A timeout may have reached Brevo.
    const [retry] = await mailingRest('event_mailing_deliveries', { ...key, state: 'eq.rejected' }, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ state: 'processing' }),
    })
    if (!retry) return 'already_registered'
  }

  const [current] = await mailingRest('event_mailing_permissions', eligible)
  let state = 'excluded'
  if (current) {
    const link = `${site}/evento/${encodeURIComponent(event.slug)}`
    const unsubscribe = `${site}/mailing/baja#${current.unsubscribe_token}`
    const notice = 'Podés darte de baja de estas invitaciones o solicitar el retiro o bloqueo total o parcial de tus datos.'
    try {
      const response = await sendBrevoMessage({
        to: [{ email }], subject, tags: ['invitacion-evento'],
        textContent: `${message}\n\nVer evento e inscripción: ${link}\n\n${sender.name} · ${sender.email}\n\n${notice}\nDesuscribirme: ${unsubscribe}\nConsultas de datos personales: ${sender.email}`,
        htmlContent: `<!doctype html><html lang="es"><body>
          <main style="margin:auto;max-width:600px;padding:24px;color:#4f4c4d;font:16px/1.6 Arial,sans-serif">
            <h1 style="color:#285a47">${escapeHtml(subject)}</h1>
            <p>${escapeHtml(message).replaceAll('\n', '<br>')}</p>
            <p><a href="${link}" style="color:#285a47;font-weight:bold">Ver evento e inscripción</a></p>
            <hr><p>${sender.name} · ${sender.email}</p>
            <p>${notice} Para consultas, escribí a <a href="mailto:${sender.email}">${sender.email}</a>.</p>
            <p><a href="${unsubscribe}" style="display:inline-block;padding:9px 15px;background:#285a47;color:#fff;border-radius:6px">No quiero recibir más invitaciones</a></p>
          </main></body></html>`,
      })
      state = response.ok ? 'accepted' : response.status < 500 ? 'rejected' : 'uncertain'
    } catch {
      state = 'uncertain'
    }
  }
  await mailingRest('event_mailing_deliveries', key, {
    method: 'PATCH', body: JSON.stringify({ state }),
  })
  return state
}

module.exports = {
  buildContactDirectory, verifyMailingAdmin, mailingRows, mailingRest, normalizeEmail,
  emailPattern, sendInvitation, sendingEnabled, sendUnsubscribeReceipt, sendBrevoMessage, site,
  personalUnsubscribeLink, decemberEvent,
}
