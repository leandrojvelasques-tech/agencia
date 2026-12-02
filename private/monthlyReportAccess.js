const catalog = require('./reportAccess')

const cayo = {
  id: 'cayo-coco-noviembre-2026',
  label: 'Noviembre 2026 · Reseñas relevadas',
  period: 'Noviembre 2026',
  file: 'cayo-coco-noviembre-2026.html',
  pdfFile: 'cayo-coco-noviembre-2026.pdf',
  score: 4.76, historicalScore: 4.2, reviews: 50, answered: null, positiveRate: 96,
  accent: '#f4c400',
  category: 'Reportes mensuales de encuestas de Google',
  summary: '50 reseñas relevadas, con promedio 4,76 y 96% positivas. Incluye las menciones al equipo y la estimación para llegar a 4,3 en Google.'
}
const puerto = { id: 'puerto-cangrejo-noviembre-2026', label: 'Noviembre 2026 · Reseñas relevadas', period: 'Noviembre 2026', file: 'puerto-cangrejo-noviembre-2026.html', pdfFile: 'puerto-cangrejo-noviembre-2026.pdf', score: 4.82, historicalScore: 4.5, reviews: 60, answered: null, positiveRate: 98.3, accent: '#9e1017', category: 'Reportes mensuales de encuestas de Google', summary: '60 reseñas, con promedio 4,82 y 98,3% positivas. Incluye todas las menciones al equipo.' }

const jubilarse = {
  id: 'consultora-jubilarse-noviembre-2026',
  label: 'Noviembre 2026 · Reseñas de Google',
  period: 'Noviembre 2026',
  file: 'consultora-jubilarse-noviembre-2026.html',
  pdfFile: 'consultora-jubilarse-noviembre-2026.pdf',
  score: 4.86, historicalScore: 4.92, reviews: 7, answered: null, positiveRate: 100,
  accent: '#344a40',
  category: 'Reportes mensuales de encuestas de Google',
  summary: 'Siete reseñas, promedio 4,86 y 100% positivas. Incluye cinco reseñas publicadas el 1 de diciembre por atenciones de noviembre.',
}

const updates = [
  { previous: 'consultora-jubilarse-octubre-2026', report: jubilarse },
  { previous: 'cayo-coco-octubre-2026', report: cayo },
  { previous: 'puerto-cangrejo-octubre-2026', report: puerto }
]

function findAccess(token) {
  const access = catalog.findAccess(token)
  if (!access) return null
  const update = updates.find(({ previous }) => access.reports.some(item => item.id === previous))
  if (!update || access.reports.some(item => item.id === update.report.id)) return access
  return { ...access, reports: [update.report, ...access.reports] }
}

function getReportLink(id, baseUrl) {
  const update = updates.find(({ report }) => report.id === id)
  if (!update) return catalog.getReportLink(id, baseUrl)
  const link = catalog.getReportLink(update.previous, baseUrl)
  return link && link.slice(0, -update.previous.length) + id
}

function getAdminReports() {
  const reports = catalog.getAdminReports()
  for (const { previous, report } of updates) {
    const index = reports.findIndex(item => item.id === previous)
    if (index < 0 || reports.some(item => item.id === report.id)) continue
    const { file, label, ...summary } = report
    reports.splice(index, 0, { ...summary, client: reports[index].client })
  }
  return reports
}

module.exports = { findAccess, getReportLink, getAdminReports }
