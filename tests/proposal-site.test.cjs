const { test } = require('node:test')
const assert = require('node:assert/strict')
const { serveProposalSite } = require('../lib/serveProposalSite')

const page = '/presupuesto/2026-01-ejemplo-v01/p-' + 'a'.repeat(32) + '/'
const site = { source: 'proposal_site', source_url: 'https://www.leandrovelasques.com.ar' + page }

test('el panel prioriza la URL de la landing importada y conserva las versiones anteriores', async () => {
  const { getProposalPublicPath } = await import('../shared/proposal-links.mjs')
  const proposal = { subtitle: '2026-01-ejemplo-v01', crm_proposal_imports: [site] }
  assert.equal(getProposalPublicPath(proposal), page)
  const other = { ...site, source_url: 'https://example.org' + page }
  assert.equal(getProposalPublicPath({ ...proposal, crm_proposal_imports: [other] }), '/presupuesto/2026-01-ejemplo-v01')
  assert.equal(getProposalPublicPath({ title: 'Plan básico', share_token: 'abc' }), '/presupuesto/plan-basico/abc')
})

test('preserva otras rutas y sirve únicamente los recursos de la versión enlazada', async t => {
  const files = { '.pdf': 'application/pdf', '.html': 'text/html' }
  const get = async (path, method = 'GET') => {
    const res = {
      statusCode: 200, headers: {},
      setHeader(k, v) { this.headers[k] = v },
      end(body) { this.body = body },
    }
    const matched = await serveProposalSite({ method }, res, path, files, r => r.setHeader('Cache-Control', 'no-store'))
    return matched ? res : null
  }
  assert.equal(await get('/presupuesto/2026-01-ejemplo-v01'), null)
  assert.equal((await get(page + 'config.json')).statusCode, 404)
  assert.equal((await get(page, 'POST')).statusCode, 405)
  const previous = process.env
  process.env = { ...previous, VITE_SUPABASE_URL: 'https://example.org', SUPABASE_SERVICE_ROLE_KEY: 'test' }
  t.after(() => { process.env = previous })
  t.mock.method(global, 'fetch', async url => {
    assert.equal(url.pathname, '/storage/v1/object/authenticated/proposal-sites/' + page.slice('/presupuesto/'.length) + 'propuesta.pdf')
    return new Response('pdf')
  })
  const pdf = await get(page + 'propuesta.pdf')
  assert.equal(pdf.statusCode, 200)
  assert.equal(pdf.headers['Cache-Control'], 'no-store')
  assert.equal(pdf.headers['Content-Type'], 'application/pdf')
  assert.equal(pdf.body.toString(), 'pdf')
})
