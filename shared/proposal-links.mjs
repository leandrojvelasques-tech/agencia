export function getProposalPath(proposal) {
  const slug = (proposal.title || 'presupuesto')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'presupuesto'
  return `/presupuesto/${slug}/${encodeURIComponent(proposal.share_token)}`
}

// Sólo el listado del panel consulta los enlaces de importación.
export function getProposalPublicPath(proposal) {
  const site = proposal.crm_proposal_imports?.find(row => row.source === 'proposal_site')
  const match = site?.source_url?.match(/^https:\/\/www\.leandrovelasques\.com\.ar(\/presupuesto\/\d{4}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*-v\d{2}\/p-[0-9a-f]{32}\/)$/)
  if (match) return match[1]
  const sourceText = [proposal?.description, proposal?.subtitle, proposal?.title].filter(Boolean).join(' ')
  const versionCode = sourceText.match(/\b\d{4}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*-v\d{2}\b/i)?.[0]
  return versionCode ? `/presupuesto/${versionCode.toLowerCase()}` : getProposalPath(proposal)
}
