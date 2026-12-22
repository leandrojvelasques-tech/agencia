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
  if (!event || !event.show_on_home || !/^[a-z0-9-]+$/.test(event.slug) || event.is_public !== true || event.status !== 'published') return '';
  const dates = (event.offered_dates?.length ? event.offered_dates : [event.event_date])
    .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
  const today = argentinaDateKey(now);
  if (!dates.length || dates.at(-1) < today) return '';
  const dateFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const labelDate = date => dateFormat.format(new Date(`${date}T12:00:00Z`));
  const prices = Array.isArray(event.prices) ? event.prices : [];
  const datePrices = prices.length > 0 && prices.every(tier => tier.pricing_mode === 'date');
  const currentTier = prices.find(tier => tier.start_date && tier.start_date <= today && (!tier.end_date || today <= tier.end_date));
  const nextTier = [...prices].filter(tier => tier.start_date > today).sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const canRegister = event.registrations_open !== false && ['self', 'both'].includes(event.registration_mode);
  const status = !canRegister ? 'Inscripción no disponible'
    : datePrices && !currentTier ? (nextTier ? `Inscripción desde el ${labelDate(nextTier.start_date)}` : 'Inscripción no disponible')
    : 'Inscripciones abiertas';
  const image = safeImageUrl(event.banner_url) || safeImageUrl(event.official_banner_url);
  const href = '/evento/' + event.slug;
  const title = escapeHtml(event.title);
  const next = dates.find(date => date >= today);
  const time = event.start_time ? ' · ' + escapeHtml(event.start_time.slice(0, 5)) + ' h' : '';
  const free = prices.length > 0 && prices.every(tier => /^(gratis|gratuito|sin cargo|0|\$0)$/i.test(String(tier.price).trim()));
  const subtitle = event.subtitle || (event.type === 'taller' ? 'Taller' : 'Encuentro');
  return `<article class="news-card news-card--agents">
    <a href="${href}" class="news-image" aria-label="${title}">
      <span class="news-status status-open"><i aria-hidden="true"></i> ${escapeHtml(status)}</span>
      <img src="${escapeHtml(image || '/assets/workshop-news-network.svg')}" alt="${title}" loading="lazy" style="object-fit:contain">
    </a>
    <div class="news-body">
      <p class="news-kicker">${escapeHtml(subtitle)}${free ? ' · Gratis' : ''}</p>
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
  url.searchParams.set('status', 'eq.published');
  url.searchParams.set('select', 'title,subtitle,type,description_short,slug,status,is_public,show_on_home,event_date,start_time,offered_dates,registrations_open,registration_mode,banner_url,official_banner_url,prices');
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
    const events = await loadWorkshop(options);
    return html.replace(HOME_WORKSHOP_SLOT, () => events.map(event => renderWorkshopCard(event, options.now)).join(''));
  } catch {
    // Never fall back to a stale event or an unverified registration claim.
    return html.replace(HOME_WORKSHOP_SLOT, '');
  }
}

module.exports = { HOME_WORKSHOP_SLOT, renderWorkshopCard, loadWorkshop, renderHomeWorkshop };
