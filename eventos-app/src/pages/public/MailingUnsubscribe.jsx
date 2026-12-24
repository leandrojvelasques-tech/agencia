import { useState } from 'react'

export default function MailingUnsubscribe() {
  const [token] = useState(() => window.location.hash.slice(1))
  const [receipt, setReceipt] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function unsubscribe(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response = await fetch('/api/mailing-baja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setReceipt(data.receipt)
    } catch (reason) {
      setError(reason.message || 'No pudimos confirmar la baja.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="mx-auto max-w-xl px-4 py-12 sm:py-20">
    <section className="card space-y-4 p-6 sm:p-9">
      <p className="text-sm font-semibold text-[var(--color-deep-green)]">Lic. Leandro Velasques</p>
      <h1 className="text-2xl font-extrabold text-[var(--color-deep-green)]">{receipt ? 'Baja confirmada' : 'Baja de invitaciones'}</h1>
      {receipt ? <div role="status" className="space-y-2">
        <p>Tu correo quedó excluido de las próximas invitaciones a eventos.</p>
        {receipt === 'sent' && <p>Te enviamos un correo de confirmación.</p>}
        {receipt === 'unavailable' && <p>La baja quedó registrada. El correo de confirmación no pudo enviarse.</p>}
      </div> : <form className="space-y-4" onSubmit={unsubscribe}>
        <p>Confirmá la baja si querés dejar de recibir invitaciones a nuevos eventos.</p>
        {!token && <p role="alert">Abrí el enlace de baja que figura en tu invitación.</p>}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={!token || loading} className="btn-primary">{loading ? 'Confirmando…' : 'Confirmar baja'}</button>
      </form>}
    </section>
  </main>
}
