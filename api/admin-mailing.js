const { readFile } = require('node:fs/promises')
const { join } = require('node:path')
const {
  buildContactDirectory, emailPattern, mailingRest, mailingRows, normalizeEmail,
  sendInvitation, sendingEnabled, verifyMailingAdmin, personalUnsubscribeLink, decemberEvent, site,
} = require('../lib/eventMailing')

const manualChannels = ['WhatsApp', 'Correo electrónico', 'Teléfono', 'En persona', 'Otro medio']

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' })
  try {
    if (!(await verifyMailingAdmin(req))) return res.status(403).json({ error: 'Tu sesión no tiene acceso a Mailing.' })

    if (req.method === 'GET') {
      const [registrations, permissions, events] = await Promise.all([
        mailingRows('event_mailing_registrations', { order: 'registered_at.desc,id.asc' }),
        mailingRows('event_mailing_permissions', {
          order: 'email.asc',
          select: 'email,authorized_at,authorization_source,consent_text,unsubscribed_at,last_unsubscribe_channel,manual_added_at,manual_first_name,manual_last_name,manual_company,subscriber_first_name,subscriber_last_name,online_only',
        }),
        mailingRows('events', { order: 'event_date.desc,id.asc', select: 'id,title,slug,event_date,max_capacity_virtual', is_public: 'eq.true', status: 'in.(published,in_progress)' }),
      ])
      return res.status(200).json({ contacts: buildContactDirectory(registrations, permissions), events, canSend: sendingEnabled(),
        canCopyInvitation: events.some(event => event.slug === decemberEvent), manualChannels })
    }

    if (req.body?.action === 'send') return await dispatch(req.body, res)

    const email = normalizeEmail(req.body?.email)
    if (!emailPattern.test(email) || /[,;<>]/.test(email)) return res.status(400).json({ error: 'Email no válido.' })
    if (req.body?.action === 'copy-invitation') {
      const [event] = await mailingRest('events', {
        slug: `eq.${decemberEvent}`, is_public: 'eq.true', status: 'in.(published,in_progress)', select: 'id',
      })
      if (!event) return res.status(409).json({ error: 'La invitación del 29 ya no está disponible.' })
      const url = await personalUnsubscribeLink(email)
      if (!url) return res.status(409).json({ error: 'El contacto no figura en la base o ya se dio de baja. Actualizá la lista.' })
      const template = await readFile(join(__dirname, '../private/invitacion-30-dias-ia.html'), 'utf8')
      return res.status(200).json({ html: template.replace(`${site}/mailing/baja"`, url + '"') })
    }
    const optOut = req.body?.action === 'manual-unsubscribe'
    if (req.body?.action && !optOut && req.body.action !== 'authorize') {
      return res.status(400).json({ error: 'Acción no válida.' })
    }
    const source = typeof req.body?.source === 'string' ? req.body.source.trim() : ''
    if (optOut && !manualChannels.includes(req.body.channel)) {
      return res.status(400).json({ error: 'Elegí cómo te pidieron la baja.' })
    }
    if (!optOut && (source.length < 3 || source.length > 300)) {
      return res.status(400).json({ error: 'Indicá dónde quedó registrada la autorización.' })
    }
    const [existing] = await mailingRest('event_mailing_permissions', {
      email: `eq.${email}`, select: 'manual_added_at,authorized_at,unsubscribed_at', limit: 1,
    })
    if (!existing?.manual_added_at && !existing?.authorized_at && !existing?.unsubscribed_at) {
      const [registration] = await mailingRest('event_mailing_registrations', {
        email: `eq.${email}`, select: 'id', limit: 1,
      })
      if (!registration) return res.status(404).json({ error: 'El correo no figura en Mailing.' })
    }

    if (!existing) await mailingRest('event_mailing_permissions', { on_conflict: 'email' }, {
      method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' },
      body: JSON.stringify({ email }),
    })
    if (optOut) {
      const [updated] = await mailingRest('event_mailing_permissions', {
        email: `eq.${email}`, unsubscribed_at: 'is.null', select: 'unsubscribed_at,last_unsubscribe_channel',
      }, {
        method: 'PATCH', headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ unsubscribed_at: new Date().toISOString(), last_unsubscribe_channel: req.body.channel }),
      })
      if (!updated) return res.status(409).json({ error: 'La baja ya estaba registrada. Actualizá la lista.' })
      return res.status(200).json({
        permission: 'unsubscribed', unsubscribedAt: updated.unsubscribed_at, unsubscribeChannel: updated.last_unsubscribe_channel,
      })
    }
    const [permission] = await mailingRest('event_mailing_permissions', {
      email: `eq.${email}`, unsubscribed_at: 'is.null', authorized_at: 'is.null', select: 'authorization_source,authorized_at',
    }, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ authorization_source: source, authorized_at: new Date().toISOString() }),
    })
    if (!permission) return res.status(409).json({ error: 'El estado de este correo cambió. Actualizá la lista para revisarlo.' })
    return res.status(200).json({ permission: 'authorized', permissionSource: permission.authorization_source, authorizedAt: permission.authorized_at })
  } catch {
    return res.status(503).json({ error: 'No se pudo consultar o guardar la base de Mailing. Volvé a intentar.' })
  }
}

async function dispatch({ eventId, subject, message, recipients }, res) {
  if (!sendingEnabled()) return res.status(409).json({ error: 'El envío de invitaciones está desactivado.' })
  const batch = Array.isArray(recipients) ? [...new Set(recipients.map(normalizeEmail))] : []
  if (typeof eventId !== 'string' || !/^[\da-f-]{36}$/i.test(eventId)
    || typeof subject !== 'string' || !subject.trim() || subject.length > 140 || /[\r\n]/.test(subject)
    || typeof message !== 'string' || !message.trim() || message.length > 6000
    || !batch.length || batch.length > 8 || batch.some(email => !emailPattern.test(email))) {
    return res.status(400).json({ error: 'Revisá el evento, asunto, mensaje y destinatarios.' })
  }
  const [event] = await mailingRest('events', {
    id: `eq.${eventId}`, is_public: 'eq.true', status: 'in.(published,in_progress)', select: 'id,slug,max_capacity_virtual',
  })
  if (!event?.slug) return res.status(409).json({ error: 'Elegí un evento publicado con inscripción pública.' })
  const results = await Promise.allSettled(batch.map(email => sendInvitation(event, email, subject.trim(), message.trim())))
  return res.status(200).json({ states: results.map(result => result.status === 'fulfilled' ? result.value : 'uncertain') })
}
