import { useEffect, useRef, useState } from 'react'
import invitation from '../../../../assets/invitaciones.html?raw'
import { bindInvitationForm } from '../../../../assets/invitaciones.js'
import '../../../../assets/invitaciones.css'
import './mailingSubscribe.css'

// Plantilla estática compartida con la portada. No contiene datos del usuario.
const requestForm = {
  __html: invitation.replaceAll('{{heading}}', 'h1').replace('{{category}}', 'Eventos de IA'),
}

function InvitationForm() {
  const root = useRef(null)
  useEffect(() => bindInvitationForm(root.current, 'direct'), [])
  return (
    <section ref={root} className="lv-invite" aria-labelledby="lv-invite-title"
      dangerouslySetInnerHTML={requestForm} />
  )
}

export default function MailingSubscribe() {
  const [token] = useState(() => window.location.hash.slice(1))
  const online = token.startsWith('online-')
  const [stage, setStage] = useState(token ? 'confirm' : 'request')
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
        body: JSON.stringify({ action: 'confirm', token }),
      })
      const data = await response.json()
      if (!response.ok || !data.confirmed) {
        setError(data.error || 'No pudimos confirmar la suscripción. Volvé a intentarlo.')
        return
      }
      window.history.replaceState(window.history.state, '', window.location.pathname)
      setStage('done')
    } catch {
      setError('No pudimos conectar con el sitio. Volvé a intentarlo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="lv-home lv-subscribe">
      <a className="lv-subscribe__brand" href="/">
        <img src="/assets/logo-oficial.png" alt="Leandro Velasques · Inicio" />
      </a>
      {stage === 'request' ? <InvitationForm /> : (
        <section className="lv-invite lv-subscribe__confirm" aria-live="polite">
          <p className="lv-invite__tag">Invitaciones por email</p>
          <h1 id="lv-invite-title">{stage === 'done' ? '¡Ya estás en la lista!' : 'Confirmá tu suscripción'}</h1>
          {stage === 'done' ? (
            <p>Vas a recibir por email las invitaciones a los próximos eventos{online ? ' online' : ''}. Podés darte de baja desde cualquier invitación.</p>
          ) : (
            <form onSubmit={submit}>
              <p>Quiero recibir por email invitaciones a próximos eventos{online ? ' online' : ''} del Lic. Leandro Velasques.</p>
              <p className="text-sm">La suscripción es gratuita e independiente de las inscripciones a eventos. Podés darte de baja desde cualquier invitación.</p>
              {error && <p id="lv-invite-error" role="alert">{error}</p>}
              <button type="submit" disabled={busy} className="lv-invite__submit">
                {busy ? 'Procesando…' : 'Sí, quiero recibir invitaciones'}
              </button>
              {error && (online
                ? <a href="/#invitaciones" className="lv-invite__again">Pedir otro enlace</a>
                : <button className="lv-invite__again" type="button" onClick={restart}>Pedir otro enlace</button>)}
            </form>
          )}
        </section>
      )}
    </main>
  )
}
