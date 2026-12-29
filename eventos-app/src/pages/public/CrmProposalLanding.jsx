import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProposalPath } from '../../../../shared/proposal-links.mjs'
import { useStore } from '../../store/useStore'
import { supabase } from '../../lib/supabase'
import { getPaymentAmount } from '../../lib/paymentSchedule'
import PaymentDiscountSummary from '../../components/PaymentDiscountSummary'
import './crmProposalLanding.css'

export default function CrmProposalLanding({ previewProposal = null }) {
  const { token } = useParams()
  const navigate = useNavigate()
  const { fetchProposalByToken } = useStore()
  const viewTracked = useRef(false)

  // State
  const [savedProposal, setProposal] = useState(null)
  const proposal = previewProposal || savedProposal
  const [remoteLoading, setLoading] = useState(true)
  const loading = !previewProposal && remoteLoading
  const [errorState, setErrorState] = useState(null)
  
  // Lightbox
  const [lightboxImage, setLightboxImage] = useState(null)

  useEffect(() => {
    if (previewProposal) return
    async function loadData() {
      setLoading(true)
      try {
        const data = await fetchProposalByToken(token)
        if (!data) {
          setErrorState('La propuesta comercial no existe o el enlace es inválido.')
        } else {
          setProposal(data)
          
          // Update the browser tab title dynamically
          document.title = `${data.title} · Presupuesto comercial | Leandro Velasques`
          const canonicalPath = getProposalPath(data)
          if (window.location.pathname !== canonicalPath) navigate(canonicalPath, { replace: true })

          // Track view only once per session
          if (!viewTracked.current && !data.viewed_at && data.status !== 'accepted') {
            viewTracked.current = true
            try {
              await supabase
                .from('crm_proposals')
                .update({ 
                  viewed_at: new Date().toISOString(),
                  status: data.status === 'sent' ? 'viewed' : data.status
                })
                .eq('id', data.id)
            } catch (e) {
              console.log('Could not track view:', e)
            }
          }
        }
      } catch (err) {
        console.error(err)
        setErrorState('Hubo un error al cargar el presupuesto.')
      } finally {
        setLoading(false)
      }
    }
    loadData()
  }, [token, previewProposal, navigate, fetchProposalByToken])

  const isImageFile = (type) => type && type.startsWith('image/')

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--color-refined-gray)] flex items-center justify-center p-4">
        <div className="text-center animate-pulse">
          <span className="material-symbols-outlined text-4xl text-[var(--color-deep-green)] mb-2 block animate-spin">progress_activity</span>
          <p className="text-sm font-semibold text-[var(--color-dark-gray)]/45">Cargando propuesta comercial...</p>
        </div>
      </div>
    )
  }

  if (errorState || !proposal) {
    return (
      <div className="min-h-screen bg-[var(--color-refined-gray)] flex items-center justify-center p-4">
        <div className="text-center animate-fade-in max-w-md bg-white p-8 rounded-2xl border border-gray-100 shadow-xl">
          <span className="material-symbols-outlined text-6xl text-amber-500 mb-4 block">receipt_long</span>
          <h1 className="text-2xl font-extrabold text-[var(--color-deep-green)] mb-2">Propuesta no disponible</h1>
          <p className="text-[var(--color-dark-gray)]/60 text-sm leading-relaxed mb-6">
            {errorState || 'El enlace que estás utilizando no es válido o ha expirado.'}
          </p>
          <a href="https://www.leandrovelasques.com.ar" className="btn-primary inline-flex justify-center w-full">Ir al sitio principal</a>
        </div>
      </div>
    )
  }

  const isPastValidity = proposal.valid_until && new Date(proposal.valid_until + 'T23:59:59') < new Date()
  const isAccepted = proposal.status === 'accepted'
  const isRejected = proposal.status === 'rejected'
  const isRevisionRequested = proposal.status === 'revision_requested'

  // Default bank details if database doesn't have it
  const bankDetails = proposal.payment_details || {
    banco: 'Banco ICBC',
    nombre: 'LEANDRO JOSE VELASQUES',
    cbu: '0150846601000134863268',
    alias: 'LEANDRO.TANGO',
    cuit: '20309551665',
    cuenta: 'CA $ 00150846000113486326'
  }

  // Los enlaces de demostración se muestran en el encabezado, fuera de las descargas.
  const resources = proposal.attachments || []
  const isDemo = item => item.kind === 'demo' && item.type === 'text/uri-list'
  const demo = resources.find(item => isDemo(item) &&
    /^https:\/\/(?:www\.)?leandrovelasques\.com\.ar\//.test(item.url))
  const attachments = resources.filter(item => !isDemo(item))

  return (
    <div className="proposal-document min-h-screen bg-[var(--color-refined-gray)] pb-16 relative">
      {!previewProposal && <style>{`
        @media print {
          body {
            background: white !important;
            color: #1a1a1a !important;
          }
          header, .no-print, button, .modal, footer {
            display: none !important;
          }
          .print-container {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: transparent !important;
          }
          .card {
            border: 1px solid #e2e8f0 !important;
            box-shadow: none !important;
            background: transparent !important;
          }
          .badge {
            border: 1px solid #1a1a1a !important;
            color: #1a1a1a !important;
            background: transparent !important;
          }
        }
      `}</style>}

      {/* Header */}
      <header className="glass-nav sticky top-0 z-30 no-print">
        <div className="max-w-4xl mx-auto px-6 flex items-center justify-between h-16">
          <a href="https://www.leandrovelasques.com.ar" target="_blank" rel="noreferrer" className="flex items-center gap-2">
            <img src="https://www.leandrovelasques.com.ar/logo_triskel.png" alt="Logo" className="h-7 w-auto" style={{ mixBlendMode: 'multiply' }} />
            <span className="font-heading font-extrabold text-[var(--color-deep-green)] text-sm tracking-tight">LEANDRO VELASQUES</span>
          </a>
          <button 
            disabled={!!previewProposal}
            onClick={() => window.print()} 
            className="btn-secondary !py-2 !px-4 !text-xs whitespace-nowrap flex items-center gap-1.5 shadow-sm"
          >
            <span className="material-symbols-outlined text-base">picture_as_pdf</span>
            Imprimir / Guardar PDF
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 lg:py-12 animate-fade-in print-container">
        
        {/* Status Alerts */}
        {isAccepted && (
          <div className="p-4 mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 flex items-start gap-3 no-print">
            <span className="material-symbols-outlined text-2xl text-emerald-600">check_circle</span>
            <div>
              <p className="text-sm font-bold">¡Propuesta comercial aceptada!</p>
              <p className="text-xs text-emerald-700/80 mt-0.5 leading-relaxed">
                Aprobado por {proposal.approved_by_name} ({proposal.approved_by_email}) el {new Date(proposal.approved_at).toLocaleDateString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs.
              </p>
            </div>
          </div>
        )}
        {isRejected && (
          <div className="p-4 mb-6 rounded-2xl border border-red-200 bg-red-50 text-red-800 flex items-start gap-3 no-print">
            <span className="material-symbols-outlined text-2xl text-red-500">cancel</span>
            <div>
              <p className="text-sm font-bold">Propuesta rechazada</p>
              <p className="text-xs text-red-700/80 mt-0.5 leading-relaxed">
                Motivo: "{proposal.client_feedback}"
              </p>
            </div>
          </div>
        )}
        {isRevisionRequested && (
          <div className="p-4 mb-6 rounded-2xl border border-orange-200 bg-orange-50 text-orange-800 flex items-start gap-3 no-print">
            <span className="material-symbols-outlined text-2xl text-orange-500">rate_review</span>
            <div>
              <p className="text-sm font-bold">Cambios solicitados</p>
              <p className="text-xs text-orange-700/80 mt-0.5 leading-relaxed">
                Tu comentario fue enviado: "{proposal.client_feedback}". El proveedor lo revisará y te contactará.
              </p>
            </div>
          </div>
        )}
        {isPastValidity && !isAccepted && (
          <div className="p-4 mb-6 rounded-2xl border border-amber-200 bg-amber-50/50 text-amber-800 flex items-start gap-3 no-print">
            <span className="material-symbols-outlined text-2xl text-amber-500">warning</span>
            <div>
              <p className="text-sm font-bold">Presupuesto vencido</p>
              <p className="text-xs text-amber-700/80 mt-0.5 leading-relaxed">
                Este presupuesto venció el {new Date(proposal.valid_until + 'T12:00:00').toLocaleDateString('es-AR')}. Por favor, consulta por una propuesta actualizada.
              </p>
            </div>
          </div>
        )}

        {/* Corporate Header Info */}
        <div className="proposal-hero card p-6 md:p-8 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-sm font-bold uppercase tracking-widest text-[var(--color-deep-green)]">Presupuesto comercial</p>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-[var(--color-deep-green)]">
              {proposal.proposal_number ? <span className="proposal-number font-semibold mr-2">#{proposal.proposal_number.toString().padStart(4, '0')}</span> : null}
              {proposal.title}
            </h1>
            {proposal.subtitle && (
              <p className="text-sm md:text-base text-[var(--color-dark-gray)]/65 font-medium leading-snug">{proposal.subtitle}</p>
            )}
            <div className="flex gap-2 pt-1.5 no-print flex-wrap">
              <span className={`badge ${isAccepted ? 'badge-green' : isRejected ? 'badge-red' : isRevisionRequested ? 'badge-orange' : 'badge-yellow'}`}>
                {isAccepted ? '✓ Aprobado' : isRejected ? '✘ Rechazado' : isRevisionRequested ? '✏ Cambios solicitados' : '⏳ Pendiente de revisión'}
              </span>
            </div>
            {demo && (
              <div className="proposal-demo">
                <a href={demo.url} target="_blank" rel="noopener noreferrer" title="Abrir en otra pestaña">
                  {demo.name || 'Ver demo'}
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">open_in_new</span>
                </a>
                {demo.description && <p>{demo.description}</p>}
              </div>
            )}
          </div>

          <div className="border-t md:border-t-0 md:border-l border-[var(--color-deep-green)]/8 pt-4 md:pt-0 md:pl-6 space-y-2 min-w-[200px]">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--color-dark-gray)]/40">Fecha de emisión</p>
              <p className="text-xs font-semibold">{new Date(proposal.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
            </div>
            {proposal.valid_until && (
              <div>
                <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--color-dark-gray)]/40">Válido hasta</p>
                <p className="text-xs font-semibold text-amber-700">{new Date(proposal.valid_until + 'T12:00:00').toLocaleDateString('es-AR', { day: '2-digit', month: 'long', year: 'numeric' })}</p>
              </div>
            )}
          </div>
        </div>

        {/* Client & Vendor Details */}
        <div className="proposal-parties grid md:grid-cols-2 gap-6 mb-6">
          <div className="proposal-party proposal-client card p-6 bg-white border border-[var(--color-deep-green)]/5 shadow-sm space-y-3">
            <h2 className="proposal-party-heading text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm">person</span>
              Propuesta preparada para:
            </h2>
            <div className="proposal-party-body">
            {(proposal.client_name || proposal.crm_clients) ? (
              <div className="flex items-start gap-4">
                {(proposal.client_logo_url || proposal.crm_clients?.logo_url) && (
                  <img 
                    src={proposal.client_logo_url || proposal.crm_clients?.logo_url} 
                    alt="Logo Cliente" 
                    className="w-16 h-16 rounded-lg object-contain border border-gray-100 bg-white" 
                  />
                )}
                <div className="space-y-1 text-xs">
                  <p className="text-sm font-extrabold text-[var(--color-dark-gray)]">{proposal.client_name || proposal.crm_clients?.name}</p>
                  {(proposal.client_company || proposal.crm_clients?.company) && <p className="font-semibold text-[var(--color-dark-gray)]/65">{proposal.client_company || proposal.crm_clients?.company}</p>}
                  {(proposal.client_email || proposal.crm_clients?.email) && <p className="text-[var(--color-dark-gray)]/50">{proposal.client_email || proposal.crm_clients?.email}</p>}
                  {(proposal.client_phone || proposal.crm_clients?.phone) && <p className="text-[var(--color-dark-gray)]/50">{proposal.client_phone || proposal.crm_clients?.phone}</p>}
                  {(proposal.client_address || proposal.crm_clients?.address) && <p className="text-[var(--color-dark-gray)]/50">{proposal.client_address || proposal.crm_clients?.address}</p>}
                  {(proposal.client_city || proposal.crm_clients?.city) && <p className="text-[var(--color-dark-gray)]/50">{proposal.client_city || proposal.crm_clients?.city}</p>}
                  {(proposal.client_website || proposal.crm_clients?.website) && (
                    <a href={proposal.client_website || proposal.crm_clients?.website} target="_blank" rel="noreferrer" className="text-[var(--color-deep-green)] hover:underline block truncate">
                      {proposal.client_website || proposal.crm_clients?.website}
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--color-dark-gray)]/40">Cliente no especificado</p>
            )}
            </div>
          </div>

          <div className="proposal-party proposal-provider card p-6 bg-white border border-[var(--color-deep-green)]/5 shadow-sm space-y-3">
            <h2 className="proposal-party-heading text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm">apartment</span>
              Proveedor:
            </h2>
            <div className="proposal-party-body space-y-1 text-xs">
              <p className="text-sm font-extrabold text-[var(--color-dark-gray)]">Lic. Leandro Velasques</p>
              <p className="font-semibold text-[var(--color-dark-gray)]/65">Licenciado en Administración · IA aplicada a negocios</p>
              <p className="text-[var(--color-dark-gray)]/50">leandrovelasques.com.ar</p>
              <p className="text-[var(--color-dark-gray)]/50">Comodoro Rivadavia, Chubut, Argentina</p>
            </div>
          </div>
        </div>

        {/* Description Section */}
        {proposal.description && (
          <div className="card p-6 md:p-8 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 space-y-3">
            <h2 className="text-sm font-extrabold text-[var(--color-deep-green)] border-b border-[var(--color-deep-green)]/8 pb-2 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-xl">description</span>
              Descripción General
            </h2>
            <p className="text-xs text-[var(--color-dark-gray)]/75 font-medium leading-relaxed whitespace-pre-wrap">
              {proposal.description}
            </p>
          </div>
        )}

        {/* Items Table */}
        {proposal.items && proposal.items.length > 0 && (
          <div className="card p-0 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 overflow-hidden">
            <div className="p-6 md:p-8 border-b border-[var(--color-deep-green)]/8">
              <h2 className="text-sm font-extrabold text-[var(--color-deep-green)] flex items-center gap-1.5">
                <span className="material-symbols-outlined text-xl">list_alt</span>
                Detalle de la Inversión
              </h2>
            </div>
            <div>
              <table className="proposal-items w-full text-left text-sm">
                <thead className="bg-[var(--color-refined-gray)]/50 text-[10px] font-bold uppercase tracking-widest text-[var(--color-dark-gray)]/60">
                  <tr>
                    <th className="px-6 py-4">Descripción del Ítem</th>
                    <th className="px-6 py-4 text-center">Cant.</th>
                    <th className="px-6 py-4 text-right">Precio Unit.</th>
                    <th className="px-6 py-4 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {proposal.items.map((item, idx) => (
                    <tr key={idx} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-extrabold text-[var(--color-deep-green)] text-sm">{item.title}</p>
                        {item.description && (
                          <p className="text-xs text-[var(--color-dark-gray)]/60 mt-0.5 whitespace-pre-wrap">{item.description}</p>
                        )}
                      </td>
                      <td data-label="Cantidad" className="px-6 py-4 text-center font-mono text-xs">{item.quantity}</td>
                      <td data-label="Precio unitario" className="px-6 py-4 text-right font-mono text-xs">
                        ${Number(item.unit_price).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>
                      <td data-label="Subtotal" className="px-6 py-4 text-right font-mono font-bold text-[var(--color-dark-gray)]">
                        ${(Number(item.quantity) * Number(item.unit_price)).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Attachments Gallery */}
        {attachments.length > 0 && (
          <div className="card p-6 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--color-deep-green)] border-b border-[var(--color-deep-green)]/8 pb-1.5 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm">collections</span>
              Material de Referencia
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {attachments.map((att, i) => (
                <div key={i} className="rounded-xl overflow-hidden border border-gray-100 group cursor-pointer">
                  {isImageFile(att.type) ? (
                    <img 
                      src={att.url} 
                      alt={att.name} 
                      className="w-full h-36 object-cover group-hover:scale-105 transition-transform duration-300"
                      onClick={() => setLightboxImage(att.url)}
                    />
                  ) : (
                    <a href={att.url} target="_blank" rel="noreferrer" className="block w-full h-36 flex flex-col items-center justify-center gap-1 bg-[var(--color-refined-gray)] p-2 hover:bg-[var(--color-deep-green)]/5 transition-colors">
                      <span className="material-symbols-outlined text-3xl text-[var(--color-dark-gray)]/30">
                        {att.type === 'application/pdf' ? 'picture_as_pdf' : 'insert_drive_file'}
                      </span>
                      <p className="text-[10px] font-semibold text-[var(--color-dark-gray)]/60 truncate max-w-full px-1">{att.name}</p>
                      <p className="text-[9px] text-[var(--color-deep-green)] font-bold">Click para descargar</p>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PDF Download Section */}
        {proposal.pdf_url && (
          <div className="card p-6 bg-[var(--color-deep-green)]/5 border border-[var(--color-deep-green)]/15 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 no-print">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-4xl text-[var(--color-deep-green)]">picture_as_pdf</span>
              <div>
                <h3 className="text-sm font-extrabold text-[var(--color-dark-gray)]">Propuesta Técnica Completa (Documentación)</h3>
                <p className="text-xs text-[var(--color-dark-gray)]/50 mt-0.5">Accede a las especificaciones detalladas del diagnóstico y propuesta técnica.</p>
              </div>
            </div>
            <a 
              href={proposal.pdf_url} 
              target="_blank" 
              rel="noreferrer"
              className="btn-primary !py-2.5 !px-6 !text-xs whitespace-nowrap inline-flex items-center justify-center gap-1.5 shadow-md shadow-[var(--color-deep-green)]/10"
            >
              <span className="material-symbols-outlined text-sm">download</span>
              Ver Propuesta PDF
            </a>
          </div>
        )}

        {/* PAYMENT SCHEDULE PLAN */}
        <div className="card p-6 md:p-8 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 space-y-4">
          <h2 className="text-sm font-extrabold text-[var(--color-deep-green)] border-b border-[var(--color-deep-green)]/8 pb-2 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-xl">payments</span>
            Plan de Pagos de la Propuesta
          </h2>
          
          <div className="space-y-3.5 text-xs font-semibold text-[var(--color-dark-gray)]">
            {(proposal.payment_details?.schedule && proposal.payment_details.schedule.length > 0) ? (
              proposal.payment_details.schedule.map((item, idx) => (
                <div key={item.id || idx} className={`flex justify-between items-center p-3 rounded-lg ${idx === 0 ? 'bg-[var(--color-deep-green)]/5 border border-[var(--color-deep-green)]/10' : 'bg-[var(--color-refined-gray)]/50 border border-gray-100'}`}>
                  <div>
                    <p className={`font-bold ${idx === 0 ? 'text-[var(--color-deep-green)]' : 'text-[var(--color-dark-gray)]/85'}`}>{item.name}</p>
                  </div>
                  <span className={`font-mono font-bold ${idx === 0 ? 'text-sm text-[var(--color-deep-green)]' : 'text-[var(--color-dark-gray)]'}`}>
                    ${getPaymentAmount(item, proposal.total_amount).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              ))
            ) : proposal.payment_details?.schedule ? (
              <div className="p-3.5 text-center text-xs font-semibold text-[var(--color-dark-gray)]/50 rounded-lg bg-[var(--color-refined-gray)]/30 border border-gray-100/80">
                Forma de pago: según los términos y condiciones comerciales.
              </div>
            ) : (
              <>
                <div className="flex justify-between items-center p-3 rounded-lg bg-[var(--color-deep-green)]/5 border border-[var(--color-deep-green)]/10">
                  <div>
                    <p className="font-extrabold text-[var(--color-deep-green)]">Pago Inicial (50% de anticipo al comenzar el proyecto)</p>
                    <p className="text-[10px] text-[var(--color-dark-gray)]/50 mt-0.5">Se abona al momento de firmar y dar inicio a las actividades.</p>
                  </div>
                  <span className="text-sm font-extrabold font-mono text-[var(--color-deep-green)]">
                    ${(Number(proposal.total_amount) * 0.5).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </span>
                </div>

                <div className="flex justify-between items-center p-3 rounded-lg bg-[var(--color-refined-gray)]/50 border border-gray-100">
                  <div>
                    <p className="font-bold text-[var(--color-dark-gray)]/85">Pago Final (50% restante al finalizar las etapas acordadas)</p>
                    <p className="text-[10px] text-[var(--color-dark-gray)]/50 mt-0.5">Luego de la capacitación y entrega de manual de usuario correspondiente.</p>
                  </div>
                  <span className="font-mono font-bold text-[var(--color-dark-gray)]">
                    ${(Number(proposal.total_amount) * 0.5).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </>
            )}

            <div className="proposal-total flex justify-between items-center pt-3 border-t border-[var(--color-deep-green)]/8 text-sm font-extrabold">
              <span>Total del Presupuesto Comercial:</span>
              <span className="text-lg font-extrabold text-[var(--color-deep-green)] font-mono">
                ${Number(proposal.total_amount).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <PaymentDiscountSummary discount={proposal.payment_details?.discount} totalAmount={proposal.total_amount} />
          </div>
        </div>

        {/* BANK TRANSFER PAYMENT DETAILS */}
        <div className="card p-6 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--color-deep-green)] border-b border-[var(--color-deep-green)]/8 pb-1.5 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-sm">account_balance</span>
            Información para Transferencia Bancaria
          </h2>
          <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-xs font-semibold text-[var(--color-dark-gray)]/70">
            <div><strong>Banco:</strong> {bankDetails.banco}</div>
            <div><strong>Titular:</strong> {bankDetails.nombre}</div>
            <div><strong>CBU:</strong> <span className="font-mono font-bold text-[var(--color-dark-gray)]">{bankDetails.cbu}</span></div>
            <div><strong>Alias:</strong> <span className="font-bold text-[var(--color-deep-green)]">{bankDetails.alias}</span></div>
            <div><strong>CUIT/CUIL:</strong> <span className="font-mono">{bankDetails.cuit}</span></div>
            <div><strong>Cuenta:</strong> {bankDetails.cuenta}</div>
          </div>
        </div>

        {/* Terms and Conditions */}
        {proposal.terms_conditions && (
          <div className="card p-6 bg-white border border-[var(--color-deep-green)]/5 shadow-sm mb-6 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[var(--color-deep-green)] border-b border-[var(--color-deep-green)]/8 pb-1.5 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-sm">gavel</span>
              Términos y condiciones comerciales
            </h2>
            <p className="text-xs text-[var(--color-dark-gray)]/65 font-medium leading-relaxed whitespace-pre-wrap">
              {proposal.terms_conditions}
            </p>
          </div>
        )}

        {/* Approval PDF Signature Details */}
        {isAccepted && (
          <div className="card p-6 bg-[var(--color-light-green)]/10 border-2 border-emerald-200 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 mt-6">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-widest text-emerald-800">Presupuesto Aprobado Digitalmente</p>
              <p className="text-sm font-extrabold text-[var(--color-dark-gray)]">{proposal.approved_by_name}</p>
              <p className="text-xs text-[var(--color-dark-gray)]/50">{proposal.approved_by_email}</p>
            </div>
            <div className="text-left md:text-right text-xs text-[var(--color-dark-gray)]/60">
              <p><strong>Fecha:</strong> {new Date(proposal.approved_at).toLocaleDateString('es-AR')} - {new Date(proposal.approved_at).toLocaleTimeString('es-AR')} hs</p>
              {proposal.client_feedback && <p className="mt-1"><strong>Registro:</strong> {proposal.client_feedback}</p>}
            </div>
          </div>
        )}
        <section aria-label="Firma y contacto profesional" className="proposal-signature mt-8 pt-6 border-t border-[var(--color-deep-green)]/20 space-y-2 text-sm break-words">
          <p className="text-lg font-extrabold text-[var(--color-deep-green)]">Lic. Leandro Velasques</p>
          <p>Licenciado en Administración</p>
          <p>Matrícula profesional · CPCE Chubut · Tomo III · Folio 58</p>
          <p><a href="mailto:info@leandrovelasques.com.ar" className="hover:underline">info@leandrovelasques.com.ar</a></p>
          <p>Teléfono / WhatsApp: <a href="https://wa.me/5492974059568" target="_blank" rel="noreferrer" className="hover:underline">+54 9 297 4059568</a></p>
          <p><a href="https://www.leandrovelasques.com.ar" target="_blank" rel="noreferrer" className="hover:underline">www.leandrovelasques.com.ar</a></p>
          <p>Comodoro Rivadavia, Chubut, Argentina</p>
        </section>
      </main>

      {/* Lightbox */}
      {lightboxImage && (
        <div 
          className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in no-print"
          onClick={() => setLightboxImage(null)}
        >
          <button
            onClick={() => setLightboxImage(null)}
            className="absolute top-4 right-4 bg-white/20 hover:bg-white/40 text-white rounded-full p-2 transition-all"
          >
            <span className="material-symbols-outlined text-2xl">close</span>
          </button>
          <img 
            src={lightboxImage} 
            alt="Preview" 
            className="max-w-full max-h-[90vh] rounded-xl shadow-2xl object-contain"
            onClick={e => e.stopPropagation()}
          />
        </div>
      )}

      {/* Footer */}
      <footer className="py-6 mt-12 border-t border-[var(--color-deep-green)]/8 no-print">
        <div className="max-w-4xl mx-auto px-6 text-center text-[10px] text-[var(--color-dark-gray)]/40 font-medium">
          Lic. Leandro Velasques · Presupuesto comercial
        </div>
      </footer>
    </div>
  )
}
