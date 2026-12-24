import assert from 'node:assert/strict'
import test from 'node:test'
import ExcelJS from 'exceljs'
import { createMailingWorkbook } from './mailingExport.js'

async function exportAndRead(contacts) {
  const file = await createMailingWorkbook(contacts)
  const loaded = new ExcelJS.Workbook()
  await loaded.xlsx.load(await file.xlsx.writeBuffer())
  return loaded.worksheets
}

test('Base completa de Mailing con varias páginas, los tres estados e historial separado', async () => {
  const contacts = Array.from({ length: 309 }, (_, index) => ({
    email: `contacto+${index}@example.test`, firstName: 'Ana', permission: 'unknown', events: [],
  }))
  Object.assign(contacts[0], {
    firstName: '=1+1', lastName: 'Muñoz', guest: true, permission: 'authorized', onlineOnly: true,
    authorizedAt: '2026-12-25T01:10:07.000Z', permissionSource: 'Página principal',
    consentText: 'Quiero recibir invitaciones a eventos online.', unsubscribeToken: 'no-exportar',
    events: [
      { title: 'Taller de IA', date: '2026-12-29', status: 'registered' },
      { title: 'Charla', date: '2026-11-02', status: 'attended' },
    ],
  })
  Object.assign(contacts[308], {
    manual: true, permission: 'unsubscribed', authorizedAt: '2026-11-15T12:00:00Z',
    unsubscribedAt: '2026-12-20T03:12:42Z', unsubscribeChannel: 'Teléfono',
    events: [{ title: 'Evento anterior', status: 'cancelled' }],
  })
  const [sheet, history] = await exportAndRead(contacts)
  assert.equal(sheet.name, 'Contactos')
  assert.equal(sheet.rowCount, 310)
  assert.equal(sheet.autoFilter, 'A1:P310')
  assert.equal(sheet.views[0].ySplit, 1)
  assert.equal(sheet.views[0].xSplit, 1)
  assert.equal(sheet.getCell('B2').value, '=1+1')
  assert.equal(sheet.getCell('B2').type, ExcelJS.ValueType.String)
  assert.equal(sheet.getCell('C2').value, 'Muñoz')
  assert.equal(sheet.getCell('D2').value, 'Autorizado')
  assert.equal(sheet.getCell('E2').value, 'Solo eventos online')
  assert.equal(sheet.getCell('I2').value, 2)
  assert.equal(sheet.getCell('K2').value, 'Sí')
  assert.equal(sheet.getCell('L2').value.toISOString(), '2026-12-24T22:10:07.000Z')
  assert.equal(sheet.getCell('D3').value, 'Pendiente')
  assert.equal(sheet.getCell('E3').value, 'Ninguna')
  assert.equal(sheet.getCell('D310').value, 'Dado de baja')
  assert.equal(sheet.getCell('E310').value, 'Ninguna')
  assert.equal(sheet.getCell('J310').value, 'Sí')
  assert.equal(sheet.getCell('N310').value.toISOString(), '2026-12-20T00:12:42.000Z')
  assert.equal(sheet.getCell('O310').value, 'Teléfono')
  assert.equal(history.name, 'Historial de eventos')
  assert.equal(history.rowCount, 4)
  assert.equal(history.getCell('A2').value, history.getCell('A3').value)
  assert.equal(history.getCell('F2').value.toISOString(), '2026-12-29T00:00:00.000Z')
  assert.deepEqual([2, 3, 4].map(n => history.getCell('G' + n).value), ['Inscripto', 'Asistió', 'Inscripción cancelada'])
  for (const tab of [sheet, history]) tab.eachRow(row => row.eachCell(cell => {
    assert.notEqual(cell.value, 'no-exportar')
    assert.notEqual(cell.type, ExcelJS.ValueType.Formula)
  }))
})

test('Se conservan los contactos sin evento y se evita descargar una base vacía', async () => {
  const [sheet, history] = await exportAndRead([{ email: 'manual@example.test', permission: 'authorized' }])
  assert.equal(sheet.getCell('E2').value, 'Todos los eventos')
  assert.equal(sheet.getCell('I2').value, 0)
  assert.equal(history.rowCount, 1)
  await assert.rejects(createMailingWorkbook([]), /No hay contactos/)
})
