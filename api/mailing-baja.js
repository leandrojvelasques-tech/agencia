const { mailingRest, sendUnsubscribeReceipt } = require('../lib/eventMailing')

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido.' })
  const token = req.body?.token
  if (typeof token !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(token)) {
    return res.status(404).json({ error: 'El enlace de baja no es válido.' })
  }
  try {
    const filter = { unsubscribe_token: `eq.${token}`, select: 'email' }
    const [updated] = await mailingRest('event_mailing_permissions', { ...filter, unsubscribed_at: 'is.null' }, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ unsubscribed_at: new Date().toISOString() }),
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
