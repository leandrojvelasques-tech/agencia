export function bindInvitationForm(root, origin) {
  const listeners = new AbortController()
  const { signal } = listeners
  const form = root.querySelector('#lv-invite-form')
  const error = root.querySelector('#lv-invite-error')
  const success = root.querySelector('.lv-invite__success')
  const fields = [...form.querySelectorAll('input')]
  const submit = form.querySelector('button[type="submit"]')
  const label = submit.firstChild
  const originalLabel = label.textContent
  function clearError() {
    fields.forEach(field => {
      field.removeAttribute('aria-invalid')
      field.removeAttribute('aria-describedby')
    })
    error.hidden = true
  }
  form.addEventListener('input', clearError, { signal })
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (submit.disabled) return
    clearError()
    const wrong = fields.find(field => !field.value.trim() || !field.validity.valid ||
      (field.type !== 'email' && (!/\p{L}/u.test(field.value) || /[<>\p{Cc}]/u.test(field.value))) ||
      (field.type === 'email' && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(field.value.trim())))
    if (wrong) {
      error.textContent = {firstName:'Completá tu nombre.',lastName:'Completá tu apellido.',email:'Revisá tu dirección de email.'}[wrong.name]
      error.hidden = false
      wrong.setAttribute('aria-invalid', 'true')
      wrong.setAttribute('aria-describedby','lv-invite-error')
      wrong.focus()
      return
    }
    const data = { action: 'request', origin }
    for (const field of fields) {
      data[field.name] = field.value.trim()
      field.readOnly = true
    }
    submit.disabled = true
    label.textContent = 'Enviando…'
    try {
      const response = await fetch(form.action, {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok || !result.requested) {
        error.textContent = result.error || 'No pudimos enviar el enlace. Volvé a intentarlo.'
        error.hidden = false
        return
      }
    } catch {
      if (signal.aborted) return
      error.textContent = 'No pudimos conectar con el sitio. Volvé a intentarlo.'
      error.hidden = false
      return
    } finally {
      fields.forEach(field => { field.readOnly = false })
      submit.disabled = false
      label.textContent = originalLabel
    }
    success.querySelector('strong').textContent = data.email
    form.hidden = true
    success.hidden = false
    success.focus({preventScroll:true})
    success.scrollIntoView({block:'nearest'})
  }, { signal })
  success.querySelector('button').addEventListener('click', () => {
    success.hidden = true
    form.hidden = false
    form.elements.email.select()
  }, { signal })
  return () => listeners.abort()
}
