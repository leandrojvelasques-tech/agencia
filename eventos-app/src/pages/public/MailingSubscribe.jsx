import { useState } from 'react'

export default function MailingSubscribe() {
  const [token] = useState(() => window.location.hash.slice(1))
  const online = token.startsWith('online-')
  const [stage, setStage] = useState(token ? 'confirm' : 'request')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function restart() {
    window.history.replaceState(window.history.state, '', window.location.pathname)
    setError('')
    setStage('request')
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/mailing-suscripcion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stage === 'request' ? { action: stage, email } : { action: stage, token }),
      })
      const data = await response.json()
      if (!response.ok) {
        setError(data.error)
        return
      }
      if (data.confirmed) {
        window.history.replaceState(window.history.state, '', window.location.pathname)
        setStage('done')
      } else {
        setStage('sent')
      }
    } catch {
      setError('No pudimos conectar con el sitio. Volvé a intentarlo.')
    } finally {
      setBusy(false)
    }
  }

  const headings = {
    request: '¿Te aviso del próximo encuentro?',
    sent: 'Revisá tu correo',
    confirm: 'Confirmá tu suscripción',
    done: '¡Ya estás en la lista!',
  }

  return (
    <main className="min-h-screen bg-[#e4edf3] px-4 py-10 text-[#102f47] sm:py-20">
      <section className="mx-auto max-w-lg overflow-hidden rounded-3xl bg-white shadow-lg">
        <header className="bg-[#082943] px-6 py-8 text-white sm:px-9">
          <p className="text-sm font-semibold text-[#ffaf71]">Lic. Leandro Velasques</p>
          <h1 className="mt-3 text-3xl font-extrabold leading-tight" style={{ color: '#fff' }}>{headings[stage]}</h1>
        </header>
        <div className="space-y-4 p-6 leading-relaxed sm:p-9" aria-live="polite">
          {stage === 'sent' && <>
            <p>Abrí el enlace que te enviamos a <strong className="break-all">{email}</strong> y confirmá tu suscripción. Tenés 24 horas.</p>
            <p className="text-sm">Si no lo encontrás, revisá el correo no deseado. Podés pedir otro enlace en cinco minutos.</p>
            <button type="button" className="text-sm font-semibold underline" onClick={restart}>Cambiar el email o pedir otro enlace</button>
          </>}
          {stage === 'done' && <p>Vas a recibir por email las invitaciones a los próximos eventos{online ? ' online' : ''}. Podés darte de baja desde cualquier invitación.</p>}
          {(stage === 'request' || stage === 'confirm') && <form className="space-y-5" onSubmit={submit}>
            {stage === 'request' ? <>
              <p>Dejame tu email y te aviso cuando organice un nuevo evento. Podés sumarte sin inscribirte a ninguna actividad.</p>
              <label className="block font-semibold">Tu email
                <input autoComplete="email" type="email" required maxLength={254} disabled={busy}
                  value={email} onChange={event => setEmail(event.target.value)}
                  className="form-input mt-2 w-full" placeholder="nombre@ejemplo.com" />
              </label>
              <p className="text-sm">Te vamos a enviar un enlace para confirmar que el correo es tuyo.</p>
            </> : <>
              <p>Quiero recibir por email invitaciones a próximos eventos{online ? ' online' : ''} del Lic. Leandro Velasques.</p>
              <p className="text-sm">La suscripción es gratuita e independiente de las inscripciones a eventos. Podés darte de baja desde cualquier invitación.</p>
            </>}
            {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
            <button type="submit" disabled={busy} className="w-full rounded-full bg-[#ffac6a] px-5 py-3 font-bold text-[#082943] hover:bg-[#ffbc87] disabled:opacity-60">
              {busy ? 'Procesando…' : stage === 'request' ? 'Enviarme el enlace de confirmación' : 'Sí, quiero recibir invitaciones'}
            </button>
            {stage === 'confirm' && error && (online
              ? <a href="/#invitaciones" className="text-sm underline">Pedir otro enlace</a>
              : <button className="text-sm underline" type="button" onClick={restart}>Pedir otro enlace</button>)}
          </form>}
        </div>
      </section>
    </main>
  )
}
