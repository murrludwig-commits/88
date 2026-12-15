/**
 * Aurora OS – Gemini proxy (Cloudflare Worker).
 *
 * Keeps the Google Gemini API key on the server: the iPad never sees it. Aurora sends its requests
 * here with a separate access code (header "x-aurora-token"); the worker checks the code and
 * forwards only the two Gemini calls Aurora needs to Google, adding the real key.
 *
 * Secrets / variables (never in the code, never in git):
 *   GEMINI_API_KEY  – your Google Gemini key ("AQ.…" or "AIza…")
 *   AURORA_TOKEN    – a long random access code you also enter in Aurora OS
 *   ALLOWED_ORIGIN  – the address of your Aurora OS, e.g. https://murrludwig-commits.github.io
 */
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta';

function cors(env, origin) {
  const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = allowed.length === 0 || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin || '*' : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-aurora-token',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const json = (status, body, headers) => new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

/** constant-time comparison, so the code cannot be guessed by measuring response times */
function same(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const h = cors(env, origin);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });

    if (!env.GEMINI_API_KEY || !env.AURORA_TOKEN) return json(500, { error: { message: 'Aurora-Server: GEMINI_API_KEY oder AURORA_TOKEN ist nicht eingerichtet.' } }, h);
    const allowed = (env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (allowed.length && origin && !allowed.includes(origin)) return json(403, { error: { message: 'Aurora-Server: Diese Seite darf den Server nicht benutzen.' } }, h);
    if (!same(request.headers.get('x-aurora-token') || '', env.AURORA_TOKEN)) return json(401, { error: { message: 'Aurora-Server: Zugangscode falsch.' } }, h);

    const url = new URL(request.url);
    // only the two calls Aurora needs – the worker is no open door to the whole Google API
    const isList = request.method === 'GET' && url.pathname === '/v1beta/models';
    const gen = /^\/v1beta\/models\/(gemini-[A-Za-z0-9.\-]+):generateContent$/.exec(url.pathname);
    if (!isList && !(request.method === 'POST' && gen)) return json(404, { error: { message: 'Aurora-Server: unbekannte Anfrage.' } }, h);

    const target = isList ? `${GOOGLE}/models?pageSize=1000` : `${GOOGLE}/models/${gen[1]}:generateContent`;
    const upstream = await fetch(target, {
      method: request.method,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      body: isList ? undefined : await request.text(),
    });
    return new Response(upstream.body, { status: upstream.status, headers: { ...h, 'Content-Type': 'application/json' } });
  },
};
