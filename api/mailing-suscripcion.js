const { randomBytes, createHash } = require('node:crypto')
const { emailPattern, normalizeEmail, mailingRest, sendBrevoMessage, site } = require('../lib/eventMailing')

const consent = 'Quiero recibir por email invitaciones a próximos eventos del Lic. Leandro Velasques.'
const onlineConsent = 'Quiero recibir por email invitaciones a próximos eventos online del Lic. Leandro Velasques.'
function cleanName(value) {
  if (typeof value !== 'string' || value.length > 80 || /[<>\p{Cc}]/u.test(value)) return ''
  const name = value.trim().replace(/\s+/g, ' ')
  return /\p{L}/u.test(name) ? name : ''
}
const tokenHash = token => createHash('sha256').update(token).digest('hex')
const requests = new Map()
let windowStart = 0
let total = 0

function withinLimit(req) {
  if (Date.now() - windowStart >= 60000) {
    requests.clear()
    total = 0
    windowStart = Date.now()
  }
  const address = req.headers['x-real-ip'] || req.socket.remoteAddress
  const count = requests.get(address) || 0
  if (count >= 6 || total >= 40) return false
  requests.set(address, count + 1)
  total++
  return true
}

async function callSubscription(name, args) {
  return mailingRest('rpc/' + name, {}, { method: 'POST', body: JSON.stringify(args) })
}

async function requestLink(email, profile, onlineOnly) {
  const token = (onlineOnly ? 'online-' : '') + randomBytes(32).toString('hex')
  const wording = onlineOnly ? onlineConsent : consent
  const created = await callSubscription('request_named_event_invitations', {
    p_email: email, p_token_hash: tokenHash(token), p_consent_text: wording,
    ...profile, p_online_only: onlineOnly,
  })
  if (!created) return

  const link = site + '/mailing/suscripcion#' + token
  const response = await sendBrevoMessage({
    to: [{ email }],
    subject: 'Confirmá tu suscripción a las invitaciones de Leandro Velasques',
    textContent: wording + '\n\nPara confirmar tu suscripción, abrí este enlace y aceptá en la página.\n' + link +
      '\n\nEl enlace vence en 24 horas. Si no lo pediste, ignorá este correo.',
    htmlContent: `<div style="max-width:520px;margin:auto;padding:24px;font:16px/1.55 Arial,sans-serif;color:#102f47">
      <p>Hola, ¿cómo estás?</p>
      <p>Recibimos un pedido para que te lleguen por email las invitaciones a próximos eventos${onlineOnly ? ' online' : ''} del Lic. Leandro Velasques.</p>
      <p>Si fuiste vos, abrí el enlace y confirmá en la página.</p>
      <p><a href="${link}" style="display:inline-block;background:#082943;padding:12px 22px;border-radius:24px;color:white;text-decoration:none;font-weight:bold">Revisar mi suscripción</a></p>
      <p style="font-size:14px;color:#4f535b">El enlace vence en 24 horas. Si no lo pediste, ignorá este correo.</p>
    </div>`,
  })
  if (!response.ok) throw new Error('Error al enviar la confirmación')
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' })
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) {
    return res.status(415).json({ error: 'Formato no válido.' })
  }
  const { action, token } = req.body || {}
  try {
    if (action === 'confirm') {
      const confirmed = typeof token === 'string' && /^(?:online-)?[0-9a-f]{64}$/.test(token) &&
        await callSubscription('confirm_event_invitations', { p_token_hash: tokenHash(token) })
      if (!confirmed) return res.status(410).json({ error: 'Este enlace venció o ya se usó. Si ya confirmaste, no hace falta repetirlo.' })
      return res.status(200).json({ confirmed: true })
    }

    const email = normalizeEmail(req.body?.email)
    if (action !== 'request' || !emailPattern.test(email) || /[,;<>]/.test(email)) {
      return res.status(400).json({ error: 'Revisá tu dirección de email.' })
    }
    const { origin } = req.body
    if (origin !== 'home' && origin !== 'direct') {
      return res.status(400).json({ error: 'Actualizá la página y completá el formulario de suscripción.' })
    }
    const firstName = cleanName(req.body.firstName)
    const lastName = cleanName(req.body.lastName)
    if (!firstName || !lastName) return res.status(400).json({ error: 'Revisá tu nombre y apellido.' })
    if (!withinLimit(req)) return res.status(429).json({ error: 'Esperá un minuto antes de volver a intentarlo.' })
    await requestLink(email, { p_first_name: firstName, p_last_name: lastName }, origin === 'home')
    return res.status(200).json({ requested: true })
  } catch {
    return res.status(503).json({ error: 'No pudimos completar el pedido. Volvé a intentarlo en cinco minutos.' })
  }
}
