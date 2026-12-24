import { useEffect, useRef, useState } from 'react'

export default function MailingUnsubscribe() {
  const [token, setToken] = useState(() => window.location.hash.slice(1))
  const [email, setEmail] = useState('')
  const [receipt, setReceipt] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const form = useRef(null)
  const started = useRef(false)

  useEffect(() => {
    if (!token || !document.querySelector('meta[name="mailing-user-navigation"]')) return
    function submitWhenVisible() {
      if (started.current || document.visibilityState !== 'visible' || !form.current) return
      started.current = true
      form.current.requestSubmit()
    }
    submitWhenVisible()
    document.addEventListener('visibilitychange', submitWhenVisible)
    return () => document.removeEventListener('visibilitychange', submitWhenVisible)
  }, [token])

  function restart() {
    window.history.replaceState(window.history.state, '', window.location.pathname)
    setToken('')
    setError('')
    setReceipt('')
  }

  async function unsubscribe(event) {
    event.preventDefault()
    if (loading) return
    setError('')
    setLoading(true)
    try {
      const response = await fetch('/api/mailing-baja', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(token ? { token } : { action: 'request', email }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      window.history.replaceState(window.history.state, '', window.location.pathname)
      setReceipt(data.requested ? 'requested' : data.receipt)
    } catch (reason) {
      setError(reason.message || 'No pudimos confirmar la baja.')
    } finally {
      setLoading(false)
    }
  }

  const requested = receipt === 'requested'
  const heading = requested ? 'Revisá tu correo' : receipt ? 'Baja confirmada' : 'Baja de invitaciones'

  return <main className="min-h-screen bg-[#e4edf3] px-4 py-10 text-[#102f47] sm:py-20">
    <section className="mx-auto max-w-lg overflow-hidden rounded-3xl bg-white shadow-lg">
      <header className="bg-[#082943] px-6 py-8 sm:px-9">
        <p className="text-sm font-semibold text-[#ffaf71]">Lic. Leandro Velasques</p>
        <h1 className="mt-3 text-3xl font-extrabold leading-tight" style={{ color: '#fff' }}>{heading}</h1>
      </header>
      <div className="space-y-4 p-6 leading-relaxed sm:p-9" aria-live="polite">
        {requested ? <>
          <p>Si tu correo está en la lista y sigue activo, te enviamos un enlace personal. Tocá «No quiero recibir más invitaciones» en ese correo para completar la baja.</p>
          <p className="text-sm">Revisá también el correo no deseado. Podés pedir otro enlace en cinco minutos.</p>
          <button type="button" className="text-sm font-semibold underline" onClick={restart}>Cambiar el email o pedir otro enlace</button>
        </> : receipt ? <>
          <p>Ya no vas a recibir invitaciones a nuevos eventos del Lic. Leandro Velasques.</p>
          <p>Tus inscripciones a eventos se mantienen.</p>
          {receipt === 'sent' && <p className="text-sm">Te enviamos un correo de confirmación.</p>}
          {receipt === 'unavailable' && <p className="text-sm">Guardamos la baja, aunque no pudimos enviarte el comprobante.</p>}
        </> : <form className="space-y-5" onSubmit={unsubscribe} ref={form}>
          {token ? <p>La baja solo afecta a las próximas invitaciones. Tus inscripciones a eventos se mantienen.</p> : <>
            <p>Ingresá la dirección donde recibiste la invitación. Te vamos a enviar un enlace personal para darte de baja.</p>
            <label className="block font-semibold">Tu email
              <input type="email" required autoComplete="email" maxLength={254} value={email} disabled={loading}
                onChange={e => setEmail(e.target.value)} className="form-input mt-2 w-full" placeholder="nombre@ejemplo.com" />
            </label>
          </>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
          <button type="submit" disabled={loading} className="w-full rounded-full bg-[#ffac6a] px-5 py-3 font-bold text-[#082943] hover:bg-[#ffbc87] disabled:opacity-60">
            {loading ? 'Procesando…' : token ? 'No quiero recibir más invitaciones' : 'Enviarme el enlace de baja'}
          </button>
          {token && error && <button type="button" className="text-sm underline" onClick={restart}>Pedir un nuevo enlace</button>}
        </form>}
      </div>
    </section>
  </main>
}
