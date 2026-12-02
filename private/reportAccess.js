const crypto = require('crypto')

const ACCESS = [
  {
    client: 'Puerto Cangrejo',
    token: 'w7Vsl43hdw4UGsq8bMcJIsJto08-ER_CgifP5bISUk0',
    reports: [
      { id: 'puerto-cangrejo-noviembre-2026', label: 'Noviembre 2026 · Reseñas relevadas', period: 'Noviembre 2026', file: 'puerto-cangrejo-noviembre-2026.html', pdfFile: 'puerto-cangrejo-noviembre-2026.pdf', score: 4.82, historicalScore: 4.5, reviews: 60, answered: null, positiveRate: 98.3, accent: '#9e1017', category: 'Reportes mensuales de encuestas de Google', summary: '60 reseñas, con promedio 4,82 y 98,3% positivas. Incluye todas las menciones al equipo.' },
      { id: 'puerto-cangrejo-octubre-2026', label: 'Octubre 2026 · Reseñas relevadas', period: 'Octubre 2026', file: 'puerto-cangrejo-octubre-2026.html', pdfFile: 'puerto-cangrejo-octubre-2026.pdf', score: 4.93, historicalScore: 4.43, reviews: 41, answered: null, positiveRate: 100, accent: '#9e1017', category: 'Reportes mensuales de encuestas de Google', summary: '41 reseñas relevadas, con promedio 4,93 y 100% positivas. Incluye reconocimiento del equipo y cinco fotos.' },
      { id: 'puerto-cangrejo-julio-2026', label: 'Julio 2026', period: 'Julio 2026', file: 'puerto-cangrejo-julio-2026.html', score: 4.91, historicalScore: 4.43, reviews: 22, answered: null, positiveRate: 100, accent: '#a80d13', category: 'Reportes mensuales de encuestas de Google', summary: 'Julio registra un volumen alto de opiniones y mantiene una calificación muy por encima del promedio histórico.' },
      { id: 'puerto-cangrejo-agosto-2026', label: 'Agosto 2026', period: 'Agosto 2026', file: 'puerto-cangrejo-agosto-2026.html', score: 4.69, historicalScore: 4.43, reviews: 16, answered: null, positiveRate: 93.8, accent: '#a80d13', category: 'Reportes mensuales de encuestas de Google', summary: 'Agosto registra 16 opiniones y mantiene un promedio de 4,69; el volumen se sostiene y queda un punto de atención sobre la música del salón.' },
      { id: 'puerto-cangrejo-septiembre-2026', label: 'Septiembre 2026', period: 'Septiembre 2026', file: 'puerto-cangrejo-septiembre-2026.html', score: 4.82, historicalScore: 4.43, reviews: 22, answered: null, positiveRate: 95.5, accent: '#9e1017', category: 'Reportes mensuales de encuestas de Google', summary: 'Septiembre reúne 22 opiniones, con un promedio de 4,82 y 95,5% de calificaciones positivas. Las fechas relativas de Google son aproximadas.' },
      { id: 'puerto-cangrejo-redes-sociales-septiembre-2026', label: 'Septiembre 2026 · Redes sociales (parcial)', period: 'Septiembre 2026', file: 'puerto-cangrejo-redes-sociales-septiembre-2026.html', category: 'Reportes mensuales de redes sociales', type: 'social-media', accent: '#a61620', summary: 'Relevamiento parcial desde Instagram Insights: 39.978 visualizaciones y 466 interacciones en la ventana móvil de 30 días consultada el 1 de octubre.' },
    ],
  },
  {
    client: 'Cayo Coco',
    token: 'l-BLoZq2fo2Gn1JXy5pebtrGNj8H-cVrfDXJ9Nw0Hls',
    reports: [
      { id: 'cayo-coco-octubre-2026', label: 'Octubre 2026 · Reseñas relevadas', period: 'Octubre 2026', file: 'cayo-coco-octubre-2026.html', pdfFile: 'cayo-coco-octubre-2026.pdf', score: 4.67, historicalScore: 4.2, reviews: 66, answered: null, positiveRate: 93.9, accent: '#f4c400', category: 'Reportes mensuales de encuestas de Google', summary: '66 reseñas relevadas, con promedio 4,67 y 93,9% positivas. Incluye evolución del año, comentarios completos, reconocimiento del equipo y descarga del informe en PDF.' },
      { id: 'cayo-coco-julio-2026', label: 'Julio 2026', period: 'Julio 2026', file: 'cayo-coco-julio-2026.html', score: 4.29, historicalScore: 4.14, reviews: 14, answered: null, positiveRate: 85.7, accent: '#285a47', category: 'Reportes mensuales de encuestas de Google', summary: 'Julio se mantiene por encima del promedio histórico y concentra respuestas positivas.' },
      { id: 'cayo-coco-agosto-2026', label: 'Agosto 2026', period: 'Agosto 2026', file: 'cayo-coco-agosto-2026.html', score: 4.86, historicalScore: 4.14, reviews: 22, answered: null, positiveRate: 100, accent: '#285a47', category: 'Reportes mensuales de encuestas de Google', summary: 'Agosto registra el mayor volumen del año disponible y un promedio de 4,86, por encima del promedio histórico.' },
      { id: 'cayo-coco-septiembre-2026', label: 'Septiembre 2026 · Relevamiento al 1/10', period: 'Septiembre 2026', file: 'cayo-coco-septiembre-2026.html', score: 4.68, historicalScore: 4.14, reviews: 90, answered: null, positiveRate: 93.3, accent: '#285a47', category: 'Reportes mensuales de encuestas de Google', summary: '90 opiniones relevadas, promedio 4,68 y 93,3% de calificaciones positivas. Cobertura no conciliada por fechas relativas de Google.' },
      { id: 'cayo-coco-redes-sociales-agosto-2026', label: 'Agosto 2026 · Redes sociales', period: 'Agosto 2026', file: 'cayo-coco-redes-sociales-agosto-2026.html', category: 'Reportes mensuales de redes sociales', type: 'social-media', totalInteractions: 1442, netFollowers: 215, facebookInteractions: 706, instagramInteractions: 736, accent: '#ffcb05', summary: 'Agosto concentró 1.442 interacciones con el contenido y sumó 215 seguidores netos entre Facebook e Instagram.' },
      { id: 'cayo-coco-redes-sociales-septiembre-2026', label: 'Septiembre 2026 · Redes sociales', period: 'Septiembre 2026', file: 'cayo-coco-redes-sociales-septiembre-2026.html', category: 'Reportes mensuales de redes sociales', type: 'social-media', organicViewsFacebook: 34864, organicViewsInstagram: 44461, accent: '#f2cc38', summary: 'Septiembre registró 34.864 visualizaciones orgánicas en Facebook y 44.461 en Instagram. La publicidad queda fuera de este informe.' },
    ],
  },
  {
    client: 'Consultora Jubilarse',
    token: 'Rk_1BQYee0oZwvzTYpSYMG0Khmx6KNEUFPeExlSnFG4',
    reports: [
      { id: 'consultora-jubilarse-octubre-2026', label: 'Octubre 2026 · Reseñas relevadas', period: 'Octubre 2026', file: 'consultora-jubilarse-octubre-2026.html', pdfFile: 'consultora-jubilarse-octubre-2026.pdf', score: 4.79, historicalScore: 5, reviews: 14, answered: null, positiveRate: 100, accent: '#013388', category: 'Reportes mensuales de encuestas de Google', summary: '14 reseñas relevadas, promedio 4,79 y 100% positivas. Incluye comparación con agosto y septiembre, comentarios completos, mención del equipo y descarga del PDF.' },
      { id: 'consultora-jubilarse-julio-2026', label: 'Julio 2026', period: 'Julio 2026', file: 'consultora-jubilarse-julio-2026.html', score: 5, historicalScore: null, reviews: 8, answered: null, positiveRate: 100, accent: '#013388', category: 'Reportes mensuales de encuestas de Google', summary: 'Julio reúne ocho opiniones de 5 estrellas; las seis más recientes quedan reservadas para la comparación de agosto.' },
      { id: 'consultora-jubilarse-agosto-2026', label: 'Agosto 2026', period: 'Agosto 2026', file: 'consultora-jubilarse-agosto-2026.html', score: 5, historicalScore: 5, reviews: 6, answered: null, positiveRate: 100, accent: '#013388', category: 'Reportes mensuales de encuestas de Google', summary: 'Agosto incorpora 6 opiniones, todas de 5 estrellas; el promedio visible se mantiene en 5,0.' },
      { id: 'consultora-jubilarse-septiembre-2026', label: 'Septiembre 2026', period: 'Septiembre 2026', file: 'consultora-jubilarse-septiembre-2026.html', score: 5, historicalScore: 5, reviews: 6, answered: null, positiveRate: 100, accent: '#013388', category: 'Reportes mensuales de encuestas de Google', summary: 'Septiembre registra 6 opiniones, todas de 5 estrellas; mantiene el volumen de agosto y un promedio de 5,0.' },
    ],
  },
]

function sameToken(received, expected) {
  const receivedHash = crypto.createHash('sha256').update(received || '').digest()
  const expectedHash = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(receivedHash, expectedHash)
}

function findAccess(token) {
  return ACCESS.find(access => sameToken(token, access.token)) || null
}

function getReportLink(reportId, baseUrl) {
  const access = ACCESS.find(item => item.reports.some(report => report.id === reportId))
  const report = access?.reports.find(item => item.id === reportId)
  if (!access || !report) return null
  return `${baseUrl}/informes/${access.token}/${report.id}`
}

function getAdminReports() {
  return ACCESS.flatMap(access => access.reports.map(({ file, label, ...report }) => ({ ...report, client: access.client })))
}

module.exports = { findAccess, getReportLink, getAdminReports }
