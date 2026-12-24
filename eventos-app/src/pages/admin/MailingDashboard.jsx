import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

const permissionLabels = { authorized: 'Autorizado', unknown: 'Sin autorización registrada', unsubscribed: 'Dado de baja' }
const attendanceLabels = { attended: 'Asistió', registered: 'Inscripto', cancelled: 'Inscripción cancelada' }
const deliveryLabels = {
  accepted: 'Aceptados por Brevo', rejected: 'Rechazados por Brevo', uncertain: 'Pendientes de verificar',
  excluded: 'Excluidos por estado de suscripción', already_registered: 'Ya procesados para este evento',
}
const formatSearch = value => (value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const formatDate = date => date ? date.slice(0, 10).split('-').reverse().join('/') : ''
const formatTimestamp = date => new Date(date).toLocaleString('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires', hourCycle: 'h23',
})
const contactCount = count => `${count} ${count === 1 ? 'contacto' : 'contactos'}`
const authorizedCount = count => `${count} ${count === 1 ? 'autorizado' : 'autorizados'}`
const pageSize = 25

async function mailingRequest(body, signal) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Volvé a iniciar sesión para acceder a Mailing.')
  const response = await fetch('/api/admin-mailing', {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal,
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'No se pudo completar la operación.')
  return result
}

function PersonalInvitation({ email }) {
  const [copying, setCopying] = useState(false)
  const [notice, setNotice] = useState('')
  async function copy() {
    setNotice('')
    setCopying(true)
    try {
      const result = mailingRequest({ action: 'copy-invitation', email })
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': result.then(({ html }) => new Blob([html], { type: 'text/html' })),
        'text/plain': result.then(({ html }) => {
          const doc = new DOMParser().parseFromString(html, 'text/html')
          for (const a of doc.links) a.append(' ' + a.href)
          const text = doc.body.textContent.split('\n').map(line => line.trim()).filter(Boolean).join('\n\n')
          return new Blob([text], { type: 'text/plain' })
        }),
      })])
      setNotice('Invitación copiada. Pegala en un correo individual para ' + email + '.')
    } catch {
      setNotice('No se pudo copiar. Actualizá la lista y revisá el permiso del portapapeles.')
    } finally {
      setCopying(false)
    }
  }
  return <div className="space-y-2 border-t border-[var(--color-deep-green)]/15 pt-3">
    <button className="btn-secondary" type="button" onClick={copy} disabled={copying}>
      {copying ? 'Copiando…' : 'Copiar invitación del 29'}
    </button>
    <p className="break-words">El enlace de baja es exclusivo de {email}. Usá esta copia solo para esa persona.</p>
    {notice && <p role="status" className="break-words font-semibold">{notice}</p>}
  </div>
}

export default function MailingDashboard() {
  const [directory, setDirectory] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [search, setSearch] = useState('')
  const [audience, setAudience] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState('')
  const [source, setSource] = useState('')
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)
  const [eventId, setEventId] = useState('')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState(null)
  const [sending, setSending] = useState(false)
  const [delivered, setDelivered] = useState(null)

  useEffect(() => {
    const abort = new AbortController()
    mailingRequest(undefined, abort.signal).then(setDirectory).catch(reason => {
      if (!abort.signal.aborted) setError(reason.message)
    })
    return () => abort.abort()
  }, [reload])

  const contacts = directory?.contacts || []
  const eventOptions = [...new Map(contacts.flatMap(contact => contact.events).map(event => [event.id, event])).values()]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
  const query = formatSearch(search.trim())
  const filtered = contacts.filter(contact => {
    if (status && contact.permission !== status) return false
    if (audience === 'guests' && !contact.guest) return false
    if (audience && audience !== 'guests' && !contact.events.some(event => event.id === audience)) return false
    return formatSearch([contact.firstName, contact.lastName, contact.email, contact.city, contact.occupation].join(' ')).includes(query)
  })
  const eligible = filtered.filter(contact => contact.permission === 'authorized')
  const maxPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1)
  const visiblePage = Math.min(page, maxPage)

  async function authorize(contact) {
    setSaving(true)
    setError('')
    try {
      const permission = await mailingRequest({ email: contact.email, source })
      setDirectory(previous => ({
        ...previous,
        contacts: previous.contacts.map(item => item.email === contact.email ? { ...item, ...permission } : item),
      }))
      setSource('')
    } catch (reason) {
      setError(reason.message)
    } finally {
      setSaving(false)
    }
  }

  function reviewInvitation(event) {
    event.preventDefault()
    const chosen = directory.events.find(option => option.id === eventId)
    if (!chosen || !subject.trim() || !message.trim()) return
    setDraft({ event: chosen, subject: subject.trim(), message: message.trim(), recipients: eligible.map(contact => contact.email) })
    setDelivered(null)
  }

  async function sendDraft() {
    setSending(true)
    setError('')
    const states = []
    try {
      for (let start = 0; start < draft.recipients.length; start += 8) {
        const batch = draft.recipients.slice(start, start + 8)
        const result = await mailingRequest({
          action: 'send', eventId: draft.event.id, subject: draft.subject, message: draft.message, recipients: batch,
        }).catch(reason => {
          states.push(...batch.map(() => 'uncertain'))
          throw reason
        })
        states.push(...result.states)
      }
    } catch (reason) {
      setError(reason.message)
    } finally {
      setDelivered({
        counts: states.reduce((totals, state) => ({ ...totals, [state]: (totals[state] || 0) + 1 }), {}),
        remaining: draft.recipients.length - states.length,
      })
      setDraft(null)
      setSending(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-7">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--color-deep-green)]/15 pb-5">
        <div>
          <h1 className="text-3xl font-extrabold text-[var(--color-deep-green)]">Mailing</h1>
          <p className="mt-1 text-sm">Contactos de eventos e invitaciones.</p>
        </div>
        {directory && <button type="button" className="btn-primary" onClick={() => { setEditing(!editing); setDraft(null) }} disabled={sending}>
          {editing ? 'Cerrar invitación' : 'Preparar invitación'}
        </button>}
      </header>

      {error && <div role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-900">{error}
        {!directory && <button className="ml-3 font-bold underline" type="button" onClick={() => { setError(''); setReload(reload + 1) }}>Reintentar</button>}
      </div>}
      {!directory && !error && <p role="status">Cargando contactos…</p>}

      {editing && directory && <section className="card space-y-4 p-5" aria-labelledby="invitation-title">
        <h2 id="invitation-title" className="text-xl font-bold">Invitación a un evento</h2>
        {!directory.canSend && <p className="text-sm">El envío está desactivado. Podés revisar el texto y los destinatarios.</p>}
        {draft ? <div className="space-y-3">
          <p className="text-sm">{draft.event.title} · {contactCount(draft.recipients.length)} {draft.recipients.length === 1 ? 'autorizado' : 'autorizados'}</p>
          <p className="font-bold">{draft.subject}</p>
          <p className="whitespace-pre-wrap break-words">{draft.message}</p>
          <p className="border-t border-[var(--color-deep-green)]/15 pt-3 text-sm">El correo incluye el enlace del evento y una opción personal para desuscribirse.</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Ver destinatarios</summary>
            <ul className="mt-2 max-h-44 overflow-auto">{draft.recipients.map(email => <li key={email}>{email}</li>)}</ul>
          </details>
          <div className="flex flex-wrap gap-3">
            <button className="btn-secondary" type="button" onClick={() => setDraft(null)} disabled={sending}>Volver a editar</button>
            <button className="btn-primary" type="button" disabled={!directory.canSend || !draft.recipients.length || sending} onClick={sendDraft}>
              {sending ? 'Enviando…' : `Enviar a ${contactCount(draft.recipients.length)}`}
            </button>
          </div>
        </div> : <form className="space-y-4" onSubmit={reviewInvitation}>
          <label className="block text-sm font-semibold">Evento
            <select className="form-input mt-1" value={eventId} required onChange={e => setEventId(e.target.value)}>
              <option value="">Elegí un evento publicado</option>
              {directory.events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Asunto
            <input className="form-input mt-1" value={subject} maxLength={140} required onChange={e => setSubject(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold">Mensaje
            <textarea className="form-input mt-1" value={message} rows={5} maxLength={6000} required onChange={e => setMessage(e.target.value)} />
          </label>
          <button type="submit" className="btn-secondary">Revisar invitación · {contactCount(eligible.length)}</button>
        </form>}
        {delivered && <div role="status" className="space-y-1 border-t pt-3 text-sm">
          {Object.entries(delivered.counts).map(([state, count]) => <p key={state}>{deliveryLabels[state]} · {count}</p>)}
          {delivered.remaining > 0 && <p>Sin procesar · {delivered.remaining}</p>}
        </div>}
      </section>}

      {directory && <section aria-label="Base de contactos" className="card overflow-hidden">
        <div className="grid gap-3 border-b border-[var(--color-deep-green)]/10 p-4 md:grid-cols-3">
          <label className="text-sm font-semibold">Buscar
            <input className="form-input mt-1" type="search" value={search} placeholder="Nombre, email, ciudad u ocupación" onChange={e => { setSearch(e.target.value); setPage(0) }} />
          </label>
          <label className="text-sm font-semibold">Evento o grupo
            <select className="form-input mt-1" value={audience} onChange={e => { setAudience(e.target.value); setPage(0) }}>
              <option value="">Todos los eventos</option>
              <option value="guests">Invitados del 29 de diciembre</option>
              {eventOptions.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Estado de invitaciones
            <select className="form-input mt-1" value={status} onChange={e => { setStatus(e.target.value); setPage(0) }}>
              <option value="">Todos los estados</option>
              {Object.entries(permissionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
        <p className="px-4 py-3 text-sm" aria-live="polite">{contactCount(filtered.length)} · {authorizedCount(eligible.length)} para invitaciones</p>
        {filtered.length === 0 && <p className="px-4 pb-4 text-sm">No hay contactos para estos filtros.</p>}
        <ul className="divide-y divide-[var(--color-deep-green)]/10">
          {filtered.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map(contact => {
            const expanded = selected === contact.email
            return <li className="px-4" key={contact.email}>
              <button className="grid w-full gap-2 py-4 text-left md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-center" type="button" aria-expanded={expanded}
                onClick={() => { setSelected(expanded ? '' : contact.email); setSource('') }} disabled={saving}>
                <span className="min-w-0 break-words">
                  <span className="block font-bold">{[contact.firstName, contact.lastName].filter(Boolean).join(' ') || 'Sin nombre registrado'}</span>
                  <span className="block text-sm">{contact.email}</span>
                </span>
                <span className="min-w-0 break-words text-sm">{[contact.city, contact.occupation].filter(Boolean).join(' · ') || '—'}</span>
                <span className="text-sm">
                  {contact.guest && <span className="mb-1 block font-semibold text-[var(--color-deep-green)]">Invitado del 29/12</span>}
                  {permissionLabels[contact.permission]}
                </span>
                <span aria-hidden="true" className="material-symbols-outlined">{expanded ? 'expand_less' : 'expand_more'}</span>
              </button>
              {expanded && <div className="space-y-3 rounded-lg bg-[var(--color-refined-gray)] p-4 mb-4 text-sm">
                <h3 className="font-bold">Historial de eventos</h3>
                {!contact.events.length && <p>Suscripción sin inscripciones a eventos.</p>}
                <ul className="space-y-1">{contact.events.map(event => <li key={event.id}>
                  {[event.title, formatDate(event.date), attendanceLabels[event.status]].filter(Boolean).join(' · ')}
                </li>)}</ul>
                {contact.permissionSource && <p>
                  {contact.unsubscribedAt ? 'Autorización anterior' : 'Autorización'} · {contact.permissionSource}
                  {contact.authorizedAt && ' · ' + formatTimestamp(contact.authorizedAt)}
                </p>}
                {contact.consentText && <p>«{contact.consentText}»</p>}
                {contact.unsubscribedAt && <p className="font-semibold">Baja registrada el {formatTimestamp(contact.unsubscribedAt)}. Este contacto queda fuera de las próximas invitaciones.</p>}
                {directory.canCopyInvitation && contact.permission !== 'unsubscribed' && <PersonalInvitation email={contact.email} />}
                {contact.permission === 'unknown' && <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); authorize(contact) }}>
                  <label className="grow font-semibold">Dónde autorizó recibir invitaciones
                    <input className="form-input mt-1" value={source} required minLength={3} maxLength={300} placeholder="Por ejemplo, formulario y fecha" onChange={e => setSource(e.target.value)} />
                  </label>
                  <button className="btn-secondary" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Registrar autorización'}</button>
                </form>}
              </div>}
            </li>
          })}
        </ul>
        {maxPage > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm">
          <button className="btn-secondary" type="button" disabled={visiblePage === 0} onClick={() => setPage(visiblePage - 1)}>Anterior</button>
          <span>Página {visiblePage + 1} de {maxPage + 1}</span>
          <button className="btn-secondary" type="button" disabled={visiblePage === maxPage} onClick={() => setPage(visiblePage + 1)}>Siguiente</button>
        </div>}
      </section>}
    </div>
  )
}
