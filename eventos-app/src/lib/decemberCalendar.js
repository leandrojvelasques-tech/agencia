const slug = '30-dias-de-ia-en-60-minutos'
const date = '2026-12-29'
const zone = 'America/Argentina/Buenos_Aires'
const utcStamp = instant => instant.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'

export function decemberCalendar(event, selectedDate) {
  if (event?.slug !== slug || event.event_date !== date || !event.is_public ||
      !['published', 'in_progress'].includes(event.status) || (selectedDate && selectedDate !== date)) return null
  const time = event.start_time?.slice(0, 5)
  const minutes = event.duration_minutes
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isInteger(minutes) || minutes < 1) return null

  // Argentina is UTC−03:00 on this date. Do not use the visitor's time zone.
  const start = new Date(`${date}T${time}:00-03:00`)
  const end = new Date(start.getTime() + minutes * 60000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: utcStamp(start) + '/' + utcStamp(end),
    stz: zone,
    etz: zone,
    location: 'Google Meet',
    details: 'Encuentro con el Lic. Leandro Velasques.\n\nMás información en https://www.leandrovelasques.com.ar/evento/' + slug,
  })
  const clock = new Intl.DateTimeFormat('es-AR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  return {
    href: 'https://calendar.google.com/calendar/r/eventedit?' + params,
    schedule: `${clock.format(start)} a ${clock.format(end)} h (Argentina)`,
  }
}
