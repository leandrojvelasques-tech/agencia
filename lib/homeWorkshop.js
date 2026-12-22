const { getPublicSupabaseConfig } = require('./supabasePublicConfig');
const HOME_WORKSHOP_SLOT = '<!-- HOME_WORKSHOP -->';
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

function argentinaDateKey(now) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function safeImageUrl(value) {
  if (!value) return '';
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value)) return value;
  try { return new URL(value).protocol === 'https:' ? value : ''; } catch { return ''; }
}

function renderWorkshopCard(event, now = new Date()) {
  if (!event || !event.show_on_home || !/^[a-z0-9-]+$/.test(event.slug) || event.is_public !== true || !['published', 'completed'].includes(event.status)) return '';
  const dates = (event.offered_dates?.length ? event.offered_dates : [event.event_date])
    .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
  const today = argentinaDateKey(now);
  const finished = event.status === 'completed';
  if (!dates.length || (!finished && dates.at(-1) < today)) return '';
  const dateFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const labelDate = date => dateFormat.format(new Date(`${date}T12:00:00Z`));
  const prices = Array.isArray(event.prices) ? event.prices : [];
  const datePrices = prices.length > 0 && prices.every(tier => tier.pricing_mode === 'date');
  const currentTier = prices.find(tier => tier.start_date && tier.start_date <= today && (!tier.end_date || today <= tier.end_date));
  const nextTier = [...prices].filter(tier => tier.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const canRegister = event.registrations_open !== false && ['self', 'both'].includes(event.registration_mode);
  const status = finished ? 'Evento finalizado' : !canRegister ? 'Inscripción no disponible'
    : datePrices && !currentTier ? (nextTier ? `Inscripción desde el ${labelDate(nextTier.start_date)}` : 'Inscripción no disponible')
    : 'Inscripciones abiertas';
  const home = safeImageUrl(event.home_banner_url);
  const image = home || safeImageUrl(event.banner_url) || safeImageUrl(event.official_banner_url);
  const href = '/evento/' + event.slug;
  const title = escapeHtml(event.title);
  const next = finished ? dates.at(-1) : dates.find(date => date >= today);
  const time = finished ? ' de ' + next.slice(0,4) : event.start_time ? ' · ' + escapeHtml(event.start_time.slice(0, 5)) + ' h' : '';
  const free = prices.length > 0 && prices.every(tier => /^(gratis|gratuito|sin cargo|0|\$0)$/i.test(String(tier.price).trim()));
  const subtitle = event.subtitle || (event.type === 'taller' ? 'Taller' : 'Encuentro');
  return `<article class="news-card news-card--agents${finished ? ' is-finished' : ''}">
    <a href="${href}" class="news-image" aria-label="${title}">
      <img src="${escapeHtml(image || '/assets/workshop-news-network.svg')}" alt="${title}" loading="lazy" style="object-fit:${home ? 'cover' : 'contain'}">
    </a>
    <div class="news-body">
      <div class="news-workshop-status"><span class="news-status ${finished ? 'status-finished' : 'status-open'}">${finished ? '◷' : '<i aria-hidden="true"></i>'} ${escapeHtml(status)}</span></div>
      <p class="news-kicker">${escapeHtml(subtitle)}${!finished && free ? ' · Gratis' : ''}</p>
      <h3><a href="${href}">${title}</a></h3>
      <p>${escapeHtml(event.description_short)}</p>
      <div class="news-meta"><span>${labelDate(next)}${time}</span><a class="news-event-link" href="${href}">Ver evento ↗</a></div>
    </div>
  </article>`;
}

async function loadWorkshop({ env = process.env, fetchImpl = fetch } = {}) {
  const { supabaseUrl: base, supabaseKey: key } = getPublicSupabaseConfig(env);
  if (!base || !key) return [];
  const url = new URL('/rest/v1/events', base);
  url.searchParams.set('show_on_home', 'eq.true');
  url.searchParams.set('order', 'event_date.asc,start_time.asc');
  url.searchParams.set('is_public', 'eq.true');
  url.searchParams.set('status', 'in.(published,completed)');
  url.searchParams.set('select', 'title,subtitle,type,description_short,slug,status,is_public,show_on_home,event_date,start_time,offered_dates,registrations_open,registration_mode,home_banner_url,banner_url,official_banner_url,prices');
  const response = await fetchImpl(url, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error('Public workshop lookup failed');
  const events = await response.json();
  return Array.isArray(events) ? events : [];
}

async function renderHomeWorkshop(html, options = {}) {
  try {
    const rows = await loadWorkshop(options);
    // Estas actividades ya tienen tarjetas de archivo en index.html.
    const archive = new Set([
      'los-nuevos-desafios-eticos-que-plantea-la-inteligencia-artificial-al-profesional-de-cs-ec',
      'taller-de-inteligencia-artificial-para-contadores-m-dulo-automatizaciones',
      'de-la-tarea-manual-al-flujo-automatizado-con-ia',
    ]);
    const events = rows.filter(row => row.status !== 'completed' || !archive.has(row.slug))
      .sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') ||
        (a.status === 'completed' ? b.event_date.localeCompare(a.event_date) : a.event_date.localeCompare(b.event_date)));
    return html.replace(HOME_WORKSHOP_SLOT, () => events.map(event => renderWorkshopCard(event, options.now)).join(''));
  } catch {
    // Never fall back to a stale event or an unverified registration claim.
    return html.replace(HOME_WORKSHOP_SLOT, '');
  }
}

module.exports = { HOME_WORKSHOP_SLOT, renderWorkshopCard, loadWorkshop, renderHomeWorkshop };
