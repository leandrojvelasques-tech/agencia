// Las landings y sus PDF se guardan en un bucket privado, fuera del repositorio.
const siteRoute = /^\/presupuesto\/(\d{4}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*-v\d{2})\/(p-[0-9a-f]{32})(?:\/(.*))?$/;
const siteFile = /^(?:index\.html|[A-Za-z0-9_-]+\.(?:css|js|pdf)|img\/[A-Za-z0-9_-]+\.(?:jpe?g|svg|webp|png|ico))$/;

async function serveProposalSite(req, res, pathname, types, setPrivateHeaders) {
  const match = siteRoute.exec(pathname);
  if (!match) return false;
  const [, version, link, file] = match;
  const name = file || 'index.html';
  setPrivateHeaders(res);
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  const fail = (status) => {
    res.statusCode = status;
    res.end(status === 404 ? 'Enlace no válido.' : 'No se pudo cargar la propuesta.');
    return true;
  };
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return fail(405);
  }
  if (!siteFile.test(name)) return fail(404);
  if (file === undefined) {
    res.writeHead(307, { Location: pathname + '/' });
    res.end();
    return true;
  }

  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return fail(503);
  try {
    const object = new URL('/storage/v1/object/authenticated/proposal-sites/' + version + '/' + link + '/' + name, url);
    const response = await fetch(object, {
      method: req.method, redirect: 'error', signal: AbortSignal.timeout(25000),
      headers: { apikey: key, Authorization: 'Bearer ' + key },
    });
    if (!response.ok) {
      await response.body?.cancel();
      return fail([400, 404].includes(response.status) ? 404 : 502);
    }
    const body = req.method === 'HEAD' ? null : Buffer.from(await response.arrayBuffer());
    res.setHeader('Content-Type', types[name.slice(name.lastIndexOf('.'))]);
    if (name.endsWith('.pdf')) res.setHeader('Content-Disposition', 'attachment; filename="' + name + '"');
    res.end(body);
    return true;
  } catch {
    return fail(502);
  }
}

module.exports = { serveProposalSite };
