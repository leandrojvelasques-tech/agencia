const catalog = require('./reportAccess')

const november = {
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
const previous = 'cayo-coco-octubre-2026'

function findAccess(token) {
  const access = catalog.findAccess(token)
  if (!access || !access.reports.some(report => report.id === previous)) return access
  return { ...access, reports: [november, ...access.reports] }
}

function getReportLink(id, baseUrl) {
  if (id !== november.id) return catalog.getReportLink(id, baseUrl)
  const link = catalog.getReportLink(previous, baseUrl)
  return link && link.slice(0, -previous.length) + november.id
}

function getAdminReports() {
  const reports = catalog.getAdminReports()
  const index = reports.findIndex(report => report.id === previous)
  if (index !== -1) {
    const { file, label, ...summary } = november
    reports.splice(index, 0, { ...summary, client: reports[index].client })
  }
  return reports
}

module.exports = { findAccess, getReportLink, getAdminReports }
