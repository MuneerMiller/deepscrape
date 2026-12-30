// DeepScrape Live relay.
// Browsers may not read other websites directly, so the live web version asks this relay to fetch a page and hand it
// back with its status and response headers. It is deliberately narrow: GET only, public http(s) addresses only,
// pages/stylesheets/text only, a size cap, a time limit, and only the DeepScrape Live page may use it.
//
// Runs as a Cloudflare Worker (free plan is plenty). Deploy: see relay/README.md.

const ALLOWED_ORIGINS = [
  'https://muneermiller.github.io',
  'http://localhost:8787', 'http://127.0.0.1:8787',   // local testing
  'http://localhost:4790', 'http://127.0.0.1:4790',
];
const MAX_BYTES = 3 * 1024 * 1024;   // 3 MB a response
const TIMEOUT_MS = 15000;
const USER_AGENT = 'DeepScrapeLive/1.0 (+https://github.com/MuneerMiller/deepscrape)';
const TYPES = /^(text\/|application\/(xhtml\+xml|xml|json|ld\+json|rss\+xml|atom\+xml|manifest\+json))/i;

const cors = (origin) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-expose-headers': 'x-status, x-final-url, x-headers, x-truncated',
  'access-control-max-age': '86400',
  vary: 'origin',
});
const fail = (origin, status, message) => new Response(JSON.stringify({ error: message }), { status, headers: { ...cors(origin), 'content-type': 'application/json' } });

// Addresses that are not on the public internet: never fetched.
function privateHost(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h === '0.0.0.0') return true;
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  if (h.includes(':')) return h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80') || h.startsWith('::ffff:');
  return false;
}

export default {
  async fetch(request) {
    const origin = request.headers.get('origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('This relay only serves DeepScrape Live.', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
    if (request.method !== 'GET') return fail(origin, 405, 'Only GET is allowed.');

    const target = new URL(request.url).searchParams.get('url');
    let url;
    try { url = new URL(target); } catch { return fail(origin, 400, 'Give a full address, starting with http:// or https://.'); }
    const testing = globalThis.DEEPSCRAPE_RELAY_ALLOW_PRIVATE === true;   // set only by the local test harness
    if (!/^https?:$/.test(url.protocol) || (url.port && !['80', '443'].includes(url.port) && !testing)) return fail(origin, 400, 'Only ordinary http and https addresses are allowed.');
    if (url.username || url.password) return fail(origin, 400, 'Addresses with a user name or password are not allowed.');
    if (privateHost(url.hostname) && !testing) return fail(origin, 400, 'Only public websites can be scraped here.');

    let res;
    try {
      res = await fetch(url.toString(), {
        method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,text/css,text/plain,application/xml;q=0.9,*/*;q=0.5', 'accept-language': 'en' },
      });
    } catch (e) {
      return fail(origin, 502, e && e.name === 'TimeoutError' ? 'The website took too long to answer.' : 'The website could not be reached.');
    }
    // Redirects can lead somewhere private too.
    try { if (!testing && privateHost(new URL(res.url).hostname)) return fail(origin, 400, 'That address leads to a private network.'); } catch { /* keep going */ }

    const headers = {}; for (const [k, v] of res.headers) if (k !== 'set-cookie') headers[k] = v;
    headers['set-cookie-count'] = String((res.headers.getSetCookie ? res.headers.getSetCookie() : []).length);
    const cookieFlags = (res.headers.getSetCookie ? res.headers.getSetCookie() : []).map((c) => {
      const [nv, ...attrs] = c.split(';'); const name = nv.split('=')[0].trim(); const a = attrs.map((x) => x.trim().toLowerCase());
      return { name, secure: a.includes('secure'), httpOnly: a.includes('httponly'), sameSite: (a.find((x) => x.startsWith('samesite=')) || '').split('=')[1] || '' };
    });
    if (cookieFlags.length) headers['x-cookies'] = JSON.stringify(cookieFlags);

    const type = res.headers.get('content-type') || '';
    const meta = { ...cors(origin), 'x-status': String(res.status), 'x-final-url': res.url, 'x-headers': encodeURIComponent(JSON.stringify(headers)), 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };
    if (type && !TYPES.test(type)) { await res.body?.cancel(); return new Response('', { status: 200, headers: { ...meta, 'x-truncated': 'not-text' } }); }

    if (!res.body) return new Response('', { status: 200, headers: meta });
    // Read at most MAX_BYTES.
    const reader = res.body.getReader(); const chunks = []; let size = 0, truncated = false;
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > MAX_BYTES) { truncated = true; await reader.cancel(); break; }
      chunks.push(value);
    }
    const body = new Uint8Array(chunks.reduce((n, c) => n + c.byteLength, 0)); let at = 0; for (const c of chunks) { body.set(c, at); at += c.byteLength; }
    let decoder; try { decoder = new TextDecoder((type.match(/charset=([\w-]+)/i) || [])[1] || 'utf-8'); } catch { decoder = new TextDecoder('utf-8'); }
    const text = decoder.decode(body);
    return new Response(text, { status: 200, headers: { ...meta, ...(truncated ? { 'x-truncated': 'size' } : {}) } });
  },
};
