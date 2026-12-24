import { downloadWorkbook } from './downloadWorkbook.js'

const states = { authorized: 'Autorizado', unknown: 'Pendiente', unsubscribed: 'Dado de baja' }
const attendance = { attended: 'Asistió', registered: 'Inscripto', cancelled: 'Inscripción cancelada' }
const localTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Argentina/Buenos_Aires', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

// Excel stores the wall clock without a time zone. Keep it aligned with Mailing.
function argentinaDate(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  const parts = Object.fromEntries(localTime.formatToParts(date).map(({ type, value }) => [type, Number(value)]))
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second))
}

const text = value => value == null ? '' : String(value)
const yesNo = value => value ? 'Sí' : 'No'
const timestamp = 'dd/mm/yyyy hh:mm:ss'

function makeSheet(book, name, columns) {
  const sheet = book.addWorksheet(name)
  sheet.columns = columns.map(([header, width, numFmt]) => ({
    header, width, ...(numFmt ? { style: { numFmt } } : {}),
  }))
  sheet.views = [{ state: 'frozen', xSplit: 1, ySplit: 1, showGridLines: false }]
  const header = sheet.getRow(1)
  header.height = 28
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF285A47' } }
  header.alignment = { vertical: 'middle', indent: 1 }
  return sheet
}

function addRecord(sheet, values, state, lastColumnWrap = false) {
  const row = sheet.addRow(values)
  row.height = lastColumnWrap ? 36 : 21
  row.alignment = { vertical: 'middle' }
  if (row.number % 2 === 0) {
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F7F4' } }
  }
  if (lastColumnWrap) row.getCell(values.length).alignment = { vertical: 'middle', wrapText: true }
  const color = { authorized: 'FF285A47', unsubscribed: 'FF98352A', unknown: 'FF775214' }
  row.getCell(4).font = { bold: true, color: { argb: color[state] || color.unknown } }
}

export async function createMailingWorkbook(contacts) {
  if (!contacts?.length) throw new Error('No hay contactos en Mailing para descargar.')
  const { default: ExcelJS } = await import('exceljs')
  const book = new ExcelJS.Workbook()
  const identity = [['Email', 43], ['Nombre', 23], ['Apellido', 25], ['Estado de Mailing', 24]]
  const directory = makeSheet(book, 'Contactos', [
    ...identity, ['Invitaciones habilitadas', 30], ['Ciudad', 25], ['Ocupación', 32], ['Empresa', 32],
    ['Eventos', 14], ['Carga manual', 20], ['Invitado del 29/12/2026', 30],
    ['Autorización (hora AR)', 28, timestamp], ['Origen de la autorización', 54],
    ['Baja (hora AR)', 25, timestamp], ['Canal de baja', 24], ['Texto de la autorización', 65],
  ])
  const history = makeSheet(book, 'Historial de eventos', [
    ...identity, ['Evento', 72], ['Fecha del evento', 23, 'dd/mm/yyyy'], ['Participación', 29],
  ])
  // Only export directory fields. Never pass complete API objects as cells.
  for (const contact of contacts) {
    const state = contact.permission
    const person = [text(contact.email), text(contact.firstName), text(contact.lastName), states[state] || states.unknown]
    const scope = state !== 'authorized' ? 'Ninguna' : contact.onlineOnly ? 'Solo eventos online' : 'Todos los eventos'
    const events = contact.events || []
    addRecord(directory, [
      ...person, scope, text(contact.city), text(contact.occupation), text(contact.company),
      events.length, yesNo(contact.manual), yesNo(contact.guest), argentinaDate(contact.authorizedAt),
      text(contact.permissionSource), argentinaDate(contact.unsubscribedAt), text(contact.unsubscribeChannel),
      text(contact.consentText),
    ], state, Boolean(contact.consentText))
    for (const event of events) {
      const date = event.date ? new Date(text(event.date).slice(0, 10) + 'T00:00:00Z') : null
      addRecord(history, [
        ...person, text(event.title), date && !Number.isNaN(date.getTime()) ? date : null,
        attendance[event.status] || '',
      ], state)
    }
  }
  for (const sheet of book.worksheets) {
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: sheet.rowCount, column: sheet.columnCount } }
  }
  return book
}

export async function downloadMailing(contacts) {
  const book = await createMailingWorkbook(contacts)
  const date = argentinaDate(new Date()).toISOString().slice(0, 10)
  await downloadWorkbook(book, `Mailing_${date}.xlsx`)
}
