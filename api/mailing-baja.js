const {
  mailingRest, sendUnsubscribeReceipt, personalUnsubscribeLink, sendBrevoMessage, normalizeEmail, emailPattern,
} = require('../lib/eventMailing')

const recentEmails = new Map()
const recentIPs = new Map()

// A shared HTML invitation has no recipient identity. Only the mailbox owner
// gets a personal link. Never return a token or membership status to the caller.
async function requestLink(req, res) {
  const email = normalizeEmail(req.body.email)
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '') || !emailPattern.test(email) || /[,;<>]/.test(email)) {
    return res.status(400).json({ error: 'Revisá tu dirección de email.' })
  }
  const now = Date.now()
  for (const [key, until] of recentEmails) if (until <= now) recentEmails.delete(key)
  for (const [key, entry] of recentIPs) if (entry.until <= now) recentIPs.delete(key)
  const ip = req.headers['x-real-ip'] || req.socket.remoteAddress
  const window = recentIPs.get(ip) || { until: now + 60000, count: 0 }
  if (window.count >= 6 || recentEmails.size >= 200 || recentIPs.size >= 200) {
    return res.status(429).json({ error: 'Hay varios pedidos seguidos. Probá de nuevo en unos minutos.' })
  }
  recentIPs.set(ip, { ...window, count: window.count + 1 })
  if (recentEmails.has(email)) return res.status(200).json({ requested: true })
  recentEmails.set(email, now + 300000)
  try {
    const url = await personalUnsubscribeLink(email)
    if (url) {
      const response = await sendBrevoMessage({
        to: [{ email }], subject: 'Baja de invitaciones del Lic. Leandro Velasques',
        textContent: 'Para dejar de recibir invitaciones, abrí el siguiente enlace personal.\n' + url +
          '\n\nTus inscripciones a eventos se mantienen. Si no pediste la baja, ignorá este correo.',
        htmlContent: `<div style="max-width:520px;margin:auto;padding:24px;font:16px/1.55 Arial,sans-serif;color:#102f47">
          <p>Recibimos un pedido para dejar de recibir invitaciones del Lic. Leandro Velasques.</p>
          <p>Al tocar el botón vas a quedar fuera de la lista. Tus inscripciones a eventos se mantienen.</p>
          <p><a href="${url}" style="display:inline-block;padding:12px 20px;border-radius:24px;background:#082943;color:#fff;text-decoration:none;font-weight:bold">No quiero recibir más invitaciones</a></p>
          <p>Si no pediste la baja, ignorá este correo.</p></div>`,
      })
      if (!response.ok) throw new Error('No se pudo enviar el enlace')
    }
    return res.status(200).json({ requested: true })
  } catch {
    recentEmails.delete(email)
    return res.status(503).json({ error: 'No se pudo enviar el enlace. Volvé a intentarlo en unos minutos.' })
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' })
  if (req.body?.action === 'request') return requestLink(req, res)
  const token = req.body?.token
  if (typeof token !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(token)) {
    return res.status(404).json({ error: 'El enlace de baja no es válido.' })
  }
  try {
    const filter = { unsubscribe_token: `eq.${token}`, select: 'email' }
    const [updated] = await mailingRest('event_mailing_permissions', { ...filter, unsubscribed_at: 'is.null' }, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ unsubscribed_at: new Date().toISOString(), last_unsubscribe_channel: 'Enlace personal' }),
    })
    if (!updated) {
      const [previous] = await mailingRest('event_mailing_permissions', filter)
      if (!previous) return res.status(404).json({ error: 'El enlace de baja no es válido.' })
      return res.status(200).json({ receipt: 'already_unsubscribed' })
    }
    const receiptSent = await sendUnsubscribeReceipt(updated.email).catch(() => false)
    return res.status(200).json({ receipt: receiptSent ? 'sent' : 'unavailable' })
  } catch {
    return res.status(503).json({ error: 'No pudimos confirmar la baja. Volvé a intentar.' })
  }
}
