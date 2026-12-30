'use strict';
// DeepScrape's public API, version 1: for other people's apps, scripts, automation tools and AI assistants.
//
//   /v1/...            REST + JSON, documented by /v1/openapi.json (importable into ChatGPT actions, Gemini, n8n, Postman...)
//   /v1/mcp            the same tools as mcp.js, as an MCP server over HTTP, for AI clients that connect over the network
//   webhooks           a finished scrape is POSTed to an address the caller gives, signed so they can trust it
//
// Every call except /v1, /v1/openapi.json and /v1/docs needs an API key, made in the dashboard (Connect → Your own apps).
// Keys are stored only as SHA-256 hashes in data/settings.json; the key itself is shown once, when it is made.
// This module does no scraping itself: it translates /v1 calls into the dashboard's own /api calls on this computer,
// so everything started through the API appears in the dashboard and behaves exactly the same.
const crypto = require('crypto');

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const DONE = new Set(['done', 'partial', 'stopped', 'failed', 'interrupted']);
const RATE_PER_MINUTE = 300;
const SCOPES = { site: undefined, section: 'section', page: 'page' };

function createApiV1({ port, version, settings, saveSettings, mcp }) {
  settings.apiKeys = settings.apiKeys || [];      // [{ id, name, hash, start, webhookSecret, createdAt, lastUsedAt }]
  settings.webhooks = settings.webhooks || {};    // jobId -> { url, keyId, tries }
  const BASE = `http://127.0.0.1:${port}`;
  const hits = new Map();                          // keyId -> timestamps in the last minute

  // ---- talking to the dashboard's own API on this computer ----
  async function internal(route, { method = 'GET', body, raw = false } = {}) {
    const res = await fetch(BASE + route, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    if (raw) return res;
    const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    if (!res.ok) { const e = new Error((data && data.error) || `DeepScrape answered ${res.status}`); e.status = res.status; throw e; }
    return data;
  }

  // ---- keys ----
  const publicKey = (k) => ({ id: k.id, name: k.name, start: k.start, createdAt: new Date(k.createdAt).toISOString(), lastUsedAt: k.lastUsedAt ? new Date(k.lastUsedAt).toISOString() : null, webhookSecret: k.webhookSecret });
  const keys = {
    list: () => settings.apiKeys.map(publicKey),
    async create(name) {
      const key = 'ds_' + crypto.randomBytes(24).toString('base64url');
      const rec = { id: 'k' + crypto.randomBytes(5).toString('hex'), name: String(name || '').trim().slice(0, 60) || 'My app', hash: sha256(key), start: key.slice(0, 7) + '…', webhookSecret: 'whsec_' + crypto.randomBytes(18).toString('base64url'), createdAt: Date.now(), lastUsedAt: null };
      settings.apiKeys.push(rec); await saveSettings();
      return { ...publicKey(rec), key };
    },
    async revoke(id) { const before = settings.apiKeys.length; settings.apiKeys = settings.apiKeys.filter((k) => k.id !== id); if (settings.apiKeys.length !== before) await saveSettings(); return before !== settings.apiKeys.length; },
  };
  function authenticate(req) {
    const h = req.headers.authorization || ''; const given = (/^Bearer\s+(\S+)$/i.exec(h) || [])[1] || req.headers['x-api-key'];
    if (!given) return null;
    const hash = sha256(given);
    const k = settings.apiKeys.find((x) => x.hash.length === hash.length && crypto.timingSafeEqual(Buffer.from(x.hash), Buffer.from(hash)));
    if (k && (!k.lastUsedAt || Date.now() - k.lastUsedAt > 60000)) { k.lastUsedAt = Date.now(); saveSettings().catch(() => {}); }
    return k || null;
  }
  function rateLimited(k) {
    const now = Date.now(); const list = (hits.get(k.id) || []).filter((t) => now - t < 60000); list.push(now); hits.set(k.id, list);
    return list.length > RATE_PER_MINUTE ? Math.ceil((list[0] + 60000 - now) / 1000) : 0;
  }

  // ---- shapes returned to callers ----
  const scoresOf = (s) => (s && s.scores && s.scores.overall != null ? { overall: s.scores.overall, grade: s.scores.grade, areas: Object.fromEntries(Object.entries(s.scores.areas).map(([k, a]) => [k, { score: a.score, grade: a.grade, lostPointsFor: a.basis.map((b) => ({ what: b.what, points: b.points })) }])) } : null);
  const brief = (j) => ({ id: j.id, url: j.url, status: j.status, finished: DONE.has(j.status) && !j.live, pages: (j.stats || {}).pages ?? 0, queued: (j.stats || {}).queued ?? 0, createdAt: new Date(j.createdAt).toISOString(), finishedAt: j.finishedAt ? new Date(j.finishedAt).toISOString() : null, ...(j.batch ? { batch: j.batch.name } : {}) });
  async function detail(id) {
    const j = await internal(`/api/jobs/${encodeURIComponent(id)}`); const s = j.summary;
    return { ...brief(j), needsSignIn: !!(j.human || (j.stats || {}).needSignIn), error: j.error || null,
      ...(s ? { scores: scoresOf(s), stats: s.stats, accuracyCheck: s.selfCheck || null, technologies: (s.technologies || []).map((t) => t.name), issues: Object.fromEntries(Object.entries(s.issues || {}).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])) } : {}),
      links: { self: `/v1/scrapes/${j.id}`, pages: `/v1/scrapes/${j.id}/pages`, search: `/v1/scrapes/${j.id}/search?q=`, report: `/v1/scrapes/${j.id}/report?topic=scorecard&format=md` } };
  }

  // ---- webhooks ----
  async function deliver(jobId) {
    const w = settings.webhooks[jobId]; if (!w) return;
    const k = settings.apiKeys.find((x) => x.id === w.keyId); if (!k) { delete settings.webhooks[jobId]; return saveSettings(); }
    let body; try { body = JSON.stringify({ event: 'scrape.finished', sentAt: new Date().toISOString(), scrape: await detail(jobId) }); } catch { body = JSON.stringify({ event: 'scrape.finished', sentAt: new Date().toISOString(), scrape: { id: jobId } }); }
    const signature = 'sha256=' + crypto.createHmac('sha256', k.webhookSecret).update(body).digest('hex');
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const res = await fetch(w.url, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': `DeepScrape/${version}`, 'x-deepscrape-event': 'scrape.finished', 'x-deepscrape-signature': signature }, body, signal: AbortSignal.timeout(15000) });
        if (res.ok) break;
      } catch { /* try again */ }
      if (attempt < 4) await new Promise((r) => setTimeout(r, attempt * attempt * 5000));
    }
    delete settings.webhooks[jobId]; await saveSettings();
  }
  // Called by the server when any scrape ends.
  const finished = (jobId) => { if (settings.webhooks[jobId]) deliver(jobId).catch(() => {}); };
  // Webhooks whose scrape ended while DeepScrape was closed are sent once it is back.
  setTimeout(async () => { for (const id of Object.keys(settings.webhooks)) { try { const j = await internal(`/api/jobs/${id}`); if (DONE.has(j.status) && !j.live) finished(id); } catch (e) { if (e.status === 404) { delete settings.webhooks[id]; saveSettings().catch(() => {}); } } } }, 5000).unref();

  // ---- the routes ----
  const json = (res, code, body, extra = {}) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...CORS, ...extra }); res.end(JSON.stringify(body)); };
  const fail = (res, code, message, extra) => json(res, code, { error: { status: code, message } }, extra);
  const readBody = (req) => new Promise((resolve, reject) => { let b = ''; req.on('data', (d) => { b += d; if (b.length > 1e6) reject(Object.assign(new Error('The request body is too large.'), { status: 413 })); }); req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch { reject(Object.assign(new Error('The request body is not valid JSON.'), { status: 400 })); } }); });
  const intArg = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== '' && v != null ? Math.min(hi, Math.max(lo, n)) : d; };

  async function handle(req, res, u, { remote }) {
    const p = u.pathname.replace(/\/+$/, '') || '/v1';
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...CORS, 'access-control-max-age': '600' }); return res.end(); }
    const origin = remote ? `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}` : `http://localhost:${port}`;
    if (p === '/v1' && req.method === 'GET') return json(res, 200, { name: 'DeepScrape API', version: 1, app: version, docs: `${origin}/v1/docs`, openapi: `${origin}/v1/openapi.json`, mcp: `${origin}/v1/mcp`, auth: 'Send your API key as "Authorization: Bearer ds_..." (make one in the DeepScrape dashboard: Connect → Your own apps).' });
    if (p === '/v1/openapi.json' && req.method === 'GET') return json(res, 200, openapi(origin, version));
    if (p === '/v1/docs' && req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...CORS }); return res.end(docsPage(origin, version)); }

    const key = authenticate(req);
    if (!key) return fail(res, 401, 'An API key is needed. Send it as "Authorization: Bearer ds_...". Make one in the DeepScrape dashboard: Connect → Your own apps.', { 'www-authenticate': 'Bearer realm="DeepScrape"' });
    const wait = rateLimited(key); if (wait) return fail(res, 429, `Too many requests: at most ${RATE_PER_MINUTE} a minute per key. Try again in ${wait} seconds.`, { 'retry-after': String(wait) });

    try {
      let m;
      if (p === '/v1/mcp') {
        if (req.method !== 'POST') return fail(res, 405, 'Send MCP messages with POST.', { allow: 'POST' });
        const msg = await readBody(req); const many = Array.isArray(msg);
        const out = (await Promise.all((many ? msg : [msg]).map((x) => mcp.respond(x, { remote: true })))).filter(Boolean);
        if (!out.length) { res.writeHead(202, CORS); return res.end(); }
        return json(res, 200, many ? out : out[0]);
      }
      if (p === '/v1/topics' && req.method === 'GET') return json(res, 200, { topics: mcp.TOPICS, formats: ['md', 'html', 'pdf', 'docx', 'xlsx', 'json', 'csv', 'zip'] });
      if (p === '/v1/scrapes' && req.method === 'GET') { const all = await internal('/api/jobs'); const limit = intArg(u.searchParams.get('limit'), 1, 500, 50); return json(res, 200, { scrapes: all.slice(0, limit).map(brief), total: all.length }); }
      if (p === '/v1/scrapes' && req.method === 'POST') {
        const b = await readBody(req);
        if (!b.url || typeof b.url !== 'string') return fail(res, 400, 'Give the website address as "url", for example {"url": "https://example.com"}.');
        const scope = b.scope || 'site'; if (!(scope in SCOPES)) return fail(res, 400, '"scope" must be site, section or page.');
        if (b.speed && !['gentle', 'balanced', 'fast'].includes(b.speed)) return fail(res, 400, '"speed" must be gentle, balanced or fast.');
        let webhook = null;
        if (b.webhook != null) { try { webhook = new URL(b.webhook); if (!/^https?:$/.test(webhook.protocol)) throw 0; } catch { return fail(res, 400, '"webhook" must be an http or https address.'); } }
        const options = { speed: b.speed || 'balanced', maxPages: intArg(b.maxPages, 0, 1e6, 0) };
        if (scope === 'page') Object.assign(options, { maxPages: 1, maxDepth: 0, sitemap: false, wellKnown: false });
        const made = await internal('/api/jobs', { method: 'POST', body: { url: b.url, mode: SCOPES[scope], options } });
        const j = made.jobs[0];
        if (webhook) { settings.webhooks[j.id] = { url: webhook.href, keyId: key.id }; await saveSettings(); }
        return json(res, 202, { ...brief(j), webhook: webhook ? webhook.href : null, links: { self: `/v1/scrapes/${j.id}` } }, { location: `/v1/scrapes/${j.id}` });
      }
      if ((m = p.match(/^\/v1\/scrapes\/([^/]+)(?:\/(.+))?$/))) {
        const id = m[1]; const sub = m[2] || ''; const base = `/api/jobs/${encodeURIComponent(id)}`;
        if (!sub && req.method === 'GET') return json(res, 200, await detail(id));
        if (!sub && req.method === 'DELETE') { await internal(base, { method: 'DELETE' }); delete settings.webhooks[id]; await saveSettings(); return json(res, 200, { deleted: id }); }
        if (sub === 'stop' && req.method === 'POST') { await internal(`${base}/stop`, { method: 'POST' }); return json(res, 200, await detail(id)); }
        if (sub === 'pages' && req.method === 'GET') {
          let pages = await internal(`${base}/pages`); const q = (u.searchParams.get('contains') || '').toLowerCase();
          if (q) pages = pages.filter((x) => (x.url + ' ' + (x.title || '')).toLowerCase().includes(q));
          const offset = intArg(u.searchParams.get('offset'), 0, 1e7, 0); const limit = intArg(u.searchParams.get('limit'), 1, 1000, 100);
          return json(res, 200, { total: pages.length, offset, pages: pages.slice(offset, offset + limit).map((x) => ({ id: x.id, url: x.url, status: x.status ?? null, title: x.title || null, words: x.words ?? 0 })) });
        }
        if ((m = sub.match(/^pages\/(.+)$/)) && req.method === 'GET') {
          const r = await internal(`${base}/page/${encodeURIComponent(decodeURIComponent(m[1]))}`); const part = u.searchParams.get('part') || 'content';
          const pick = { content: ['url', 'title', 'markdown', 'interactions'], details: ['url', 'finalUrl', 'status', 'title', 'description', 'language', 'canonical', 'headings', 'wordCount', 'links', 'images', 'forms', 'tables', 'structuredData', 'contacts', 'technologies'], design: ['url', 'design'], security: ['url', 'responseHeaders', 'tls', 'security', 'cookies'], accessibility: ['url', 'accessibility'], all: null }[part];
          if (pick === undefined) return fail(res, 400, '"part" must be content, details, design, security, accessibility or all.');
          return json(res, 200, pick ? Object.fromEntries(pick.map((k) => [k, k === 'markdown' ? (r.markdown || (r.text && r.text.visible) || '') : r[k] ?? null])) : r);
        }
        if (sub === 'search' && req.method === 'GET') { const q = u.searchParams.get('q'); if (!q) return fail(res, 400, 'Give the text to find as ?q=...'); return json(res, 200, await internal(`${base}/search?q=${encodeURIComponent(q)}`)); }
        if (sub === 'report' && req.method === 'GET') {
          const topic = u.searchParams.get('topic') || 'scorecard'; if (!mcp.TOPICS.includes(topic)) return fail(res, 400, `"topic" must be one of: ${mcp.TOPICS.join(', ')}.`);
          const format = u.searchParams.get('format'); const r = await internal(`${base}/export?topic=${encodeURIComponent(topic)}${format ? '&format=' + encodeURIComponent(format) : ''}`, { raw: true });
          if (!r.ok) { const e = await r.json().catch(() => ({})); return fail(res, r.status === 404 ? 404 : 409, e.error || 'That report could not be made yet. Is the scrape finished?'); }
          const buf = Buffer.from(await r.arrayBuffer());
          res.writeHead(200, { 'content-type': r.headers.get('content-type') || 'application/octet-stream', 'content-length': buf.length, ...(r.headers.get('content-disposition') ? { 'content-disposition': r.headers.get('content-disposition') } : {}), 'cache-control': 'no-store', ...CORS });
          return res.end(buf);
        }
        return fail(res, 404, 'There is no such address in the DeepScrape API. See /v1/docs.');
      }
      return fail(res, 404, 'There is no such address in the DeepScrape API. See /v1/docs.');
    } catch (e) {
      const code = e.status === 404 ? 404 : e.status === 400 || e.status === 413 ? e.status : e.status === 409 ? 409 : 500;
      return fail(res, code, code === 404 ? 'No scrape or page with that id.' : e.message);
    }
  }

  return { handle, keys, finished };
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-allow-headers': 'authorization, content-type, x-api-key, mcp-protocol-version, mcp-session-id', 'access-control-expose-headers': 'location, retry-after, content-disposition' };

// ---- OpenAPI description: import it into ChatGPT (custom GPT actions), Gemini, n8n, Make, Postman or any code generator ----
function openapi(origin, version) {
  const id = { name: 'id', in: 'path', required: true, schema: { type: 'string' }, description: 'Scrape id, from POST /v1/scrapes or GET /v1/scrapes.' };
  const err = { description: 'Error', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } };
  const ok = (schema, description = 'OK') => ({ description, content: { 'application/json': { schema } } });
  return {
    openapi: '3.1.0',
    info: { title: 'DeepScrape API', version: `1 (app ${version})`, description: 'Scrape websites and read what DeepScrape found: page text, scores out of 100 for security, accessibility, speed, privacy and search, design details, documents and reports. DeepScrape respects robots.txt, never submits forms and never gets around CAPTCHAs or bot protection.' },
    servers: [{ url: origin }],
    security: [{ apiKey: [] }],
    components: {
      securitySchemes: { apiKey: { type: 'http', scheme: 'bearer', description: 'An API key from the DeepScrape dashboard (Connect → Your own apps), starting with ds_.' } },
      schemas: {
        Error: { type: 'object', properties: { error: { type: 'object', properties: { status: { type: 'integer' }, message: { type: 'string' } } } } },
        ScrapeBrief: { type: 'object', properties: { id: { type: 'string' }, url: { type: 'string' }, status: { type: 'string', enum: ['queued', 'running', 'paused', 'done', 'partial', 'stopped', 'failed', 'interrupted'] }, finished: { type: 'boolean' }, pages: { type: 'integer' }, queued: { type: 'integer' }, createdAt: { type: 'string', format: 'date-time' }, finishedAt: { type: ['string', 'null'], format: 'date-time' } } },
        Scrape: { allOf: [{ $ref: '#/components/schemas/ScrapeBrief' }, { type: 'object', properties: { needsSignIn: { type: 'boolean' }, error: { type: ['string', 'null'] }, scores: { type: ['object', 'null'], description: 'Overall and per-area scores out of 100, with what cost points.' }, stats: { type: 'object' }, accuracyCheck: { type: ['object', 'null'] }, technologies: { type: 'array', items: { type: 'string' } }, issues: { type: 'object', additionalProperties: { type: 'integer' } }, links: { type: 'object' } } }] },
      },
    },
    paths: {
      '/v1/scrapes': {
        post: { operationId: 'startScrape', summary: 'Start scraping a website', description: 'Starts a scrape and answers at once. Check GET /v1/scrapes/{id} until finished is true, or give a webhook address to be told.',
          requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['url'], properties: { url: { type: 'string', description: 'Website address, e.g. https://example.com' }, scope: { type: 'string', enum: ['site', 'section', 'page'], default: 'site', description: 'site = the whole website; section = this address and below; page = only this page' }, maxPages: { type: 'integer', minimum: 0, description: '0 = no limit' }, speed: { type: 'string', enum: ['gentle', 'balanced', 'fast'], default: 'balanced' }, webhook: { type: 'string', description: 'Optional address that is POSTed the results when the scrape ends, signed with the X-DeepScrape-Signature header (HMAC-SHA256 of the body with your key\'s webhook secret).' } } } } } },
          responses: { 202: ok({ $ref: '#/components/schemas/ScrapeBrief' }, 'Started'), 400: err, 401: err, 429: err } },
        get: { operationId: 'listScrapes', summary: 'List scrapes, newest first', parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer', default: 50, maximum: 500 } }], responses: { 200: ok({ type: 'object', properties: { scrapes: { type: 'array', items: { $ref: '#/components/schemas/ScrapeBrief' } }, total: { type: 'integer' } } }), 401: err } },
      },
      '/v1/scrapes/{id}': {
        get: { operationId: 'getScrape', summary: 'Progress and results of one scrape', parameters: [id], responses: { 200: ok({ $ref: '#/components/schemas/Scrape' }), 404: err } },
        delete: { operationId: 'deleteScrape', summary: 'Delete a scrape and everything it saved', parameters: [id], responses: { 200: ok({ type: 'object' }), 404: err } },
      },
      '/v1/scrapes/{id}/stop': { post: { operationId: 'stopScrape', summary: 'Stop a running scrape and keep what it has', parameters: [id], responses: { 200: ok({ $ref: '#/components/schemas/Scrape' }), 404: err } } },
      '/v1/scrapes/{id}/pages': { get: { operationId: 'listPages', summary: 'The pages of a scrape', parameters: [id, { name: 'contains', in: 'query', schema: { type: 'string' }, description: 'Only pages whose address or title contains this' }, { name: 'offset', in: 'query', schema: { type: 'integer', default: 0 } }, { name: 'limit', in: 'query', schema: { type: 'integer', default: 100, maximum: 1000 } }], responses: { 200: ok({ type: 'object', properties: { total: { type: 'integer' }, offset: { type: 'integer' }, pages: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, url: { type: 'string' }, status: { type: ['integer', 'null'] }, title: { type: ['string', 'null'] }, words: { type: 'integer' } } } } } }), 404: err } } },
      '/v1/scrapes/{id}/pages/{page}': { get: { operationId: 'getPage', summary: 'One page: its text as Markdown, or its details, design, security or accessibility', parameters: [id, { name: 'page', in: 'path', required: true, schema: { type: 'string' }, description: 'Page id from listPages' }, { name: 'part', in: 'query', schema: { type: 'string', enum: ['content', 'details', 'design', 'security', 'accessibility', 'all'], default: 'content' } }], responses: { 200: ok({ type: 'object' }), 404: err } } },
      '/v1/scrapes/{id}/search': { get: { operationId: 'searchScrape', summary: 'Find text across every page and document of a scrape', parameters: [id, { name: 'q', in: 'query', required: true, schema: { type: 'string' } }], responses: { 200: ok({ type: 'object' }), 404: err } } },
      '/v1/scrapes/{id}/report': { get: { operationId: 'getReport', summary: 'A report on one topic, as Markdown or as a file', description: 'format=md (default for most topics) is best for AI assistants; pdf, docx, xlsx and zip return files.', parameters: [id, { name: 'topic', in: 'query', schema: { type: 'string', enum: ['scorecard', 'security', 'design', 'accessibility', 'speed', 'privacy', 'search', 'technology', 'legal', 'content', 'everything'], default: 'scorecard' } }, { name: 'format', in: 'query', schema: { type: 'string', enum: ['md', 'html', 'pdf', 'docx', 'xlsx', 'json', 'csv', 'zip'] } }], responses: { 200: { description: 'The report', content: { 'text/markdown': {}, 'application/octet-stream': {} } }, 404: err, 409: err } } },
      '/v1/topics': { get: { operationId: 'listTopics', summary: 'Report topics and formats', responses: { 200: ok({ type: 'object' }) } } },
      '/v1/mcp': { post: { operationId: 'mcp', summary: 'MCP (Model Context Protocol) over HTTP for AI assistants', description: 'JSON-RPC 2.0 messages: initialize, tools/list, tools/call. The same tools as the DeepScrape MCP server, except saving files to the computer.', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } }, responses: { 200: ok({ type: 'object' }) } } },
    },
  };
}

// ---- human-readable docs at /v1/docs ----
function docsPage(origin, version) {
  const e = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const code = (s) => `<pre><code>${e(s)}</code></pre>`;
  const rows = [
    ['POST', '/v1/scrapes', 'Start a scrape. Body: url (required), scope (site, section or page), maxPages, speed, webhook.'],
    ['GET', '/v1/scrapes', 'List scrapes, newest first.'],
    ['GET', '/v1/scrapes/{id}', 'Progress, then scores, stats, technologies and issue counts once finished.'],
    ['POST', '/v1/scrapes/{id}/stop', 'Stop a running scrape and keep what it has.'],
    ['DELETE', '/v1/scrapes/{id}', 'Delete a scrape and everything it saved.'],
    ['GET', '/v1/scrapes/{id}/pages', 'The pages: id, address, status, title, word count. Supports contains, offset, limit.'],
    ['GET', '/v1/scrapes/{id}/pages/{page}', 'One page. part=content (Markdown text), details, design, security, accessibility or all.'],
    ['GET', '/v1/scrapes/{id}/search?q=', 'Find text across every page and document.'],
    ['GET', '/v1/scrapes/{id}/report?topic=&format=', 'A report: Markdown, HTML, PDF, Word, Excel, JSON, CSV or a ZIP pack.'],
    ['GET', '/v1/topics', 'Report topics and formats.'],
    ['POST', '/v1/mcp', 'MCP over HTTP, for AI assistants.'],
  ];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>DeepScrape API</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:32px 20px;color:#1d2328;background:#fbfbfa}h1{font-size:30px;margin:0}h2{font-size:21px;margin:34px 0 6px}pre{background:#1f262b;color:#e9eef0;padding:12px 14px;border-radius:8px;overflow:auto;font-size:13.5px}code{font-family:ui-monospace,Consolas,monospace}p code,td code,li code{background:#eceeec;padding:1px 5px;border-radius:4px;font-size:14px}table{border-collapse:collapse;width:100%;font-size:14.5px}td{border-top:1px solid #dfe2df;padding:7px 8px;vertical-align:top}td:first-child{font-weight:600;width:62px}.lead{color:#56606a}</style></head><body>
<h1>DeepScrape API</h1><p class="lead">Version 1, served by DeepScrape ${e(version)} at <code>${e(origin)}</code>. Connect your own apps, scripts, automation tools and AI assistants to the scraper.</p>
<h2>Your key</h2><p>Make a key in the DeepScrape dashboard: <b>Connect</b>, then <b>Your own apps</b>. It is shown once, so keep it somewhere safe. Send it with every call:</p>${code('Authorization: Bearer ds_your_key')}
<p>Each key can make ${RATE_PER_MINUTE} calls a minute. Removing a key in the dashboard stops it working at once.</p>
<h2>Quick start</h2>${code(`curl -X POST ${origin}/v1/scrapes \\
  -H "Authorization: Bearer ds_your_key" -H "content-type: application/json" \\
  -d '{"url": "https://example.com", "maxPages": 25}'

curl ${origin}/v1/scrapes/SCRAPE_ID -H "Authorization: Bearer ds_your_key"
curl "${origin}/v1/scrapes/SCRAPE_ID/report?topic=security&format=md" -H "Authorization: Bearer ds_your_key"`)}
${code(`// JavaScript
const api = (path, init = {}) => fetch("${origin}" + path, { ...init, headers: { authorization: "Bearer ds_your_key", "content-type": "application/json" } }).then((r) => r.json());
const { id } = await api("/v1/scrapes", { method: "POST", body: JSON.stringify({ url: "https://example.com" }) });
let s; do { await new Promise((r) => setTimeout(r, 3000)); s = await api("/v1/scrapes/" + id); } while (!s.finished);
console.log(s.scores);`)}
${code(`# Python
import requests, time
H = {"Authorization": "Bearer ds_your_key"}
s = requests.post("${origin}/v1/scrapes", json={"url": "https://example.com"}, headers=H).json()
while not s["finished"]:
    time.sleep(3); s = requests.get(f"${origin}/v1/scrapes/{s['id']}", headers=H).json()
print(s["scores"])`)}
<h2>Addresses</h2><table>${rows.map(([m, p, d]) => `<tr><td>${m}</td><td><code>${e(p)}</code><br>${e(d)}</td></tr>`).join('')}</table>
<p>The full machine-readable description is at <a href="/v1/openapi.json"><code>/v1/openapi.json</code></a>.</p>
<h2>AI assistants</h2>
<p><b>Over MCP</b> (Claude, Cursor, VS Code, and any app that supports remote MCP servers): add a server with the address <code>${e(origin)}/v1/mcp</code> and the header <code>Authorization: Bearer ds_your_key</code>. On the computer running DeepScrape, the local MCP server in the Connect window needs no key.</p>
<p><b>With an OpenAPI import</b> (ChatGPT custom GPT actions, Gemini, n8n, Make, Postman): import <code>${e(origin)}/v1/openapi.json</code> and choose API key, Bearer, with your key. Services in the cloud can only reach DeepScrape if it is reachable from the internet, see below.</p>
<p><b>In your own code</b> (OpenAI, Anthropic, Google, local models): give the model the operations in the OpenAPI file as tools, and call these addresses when it uses them.</p>
<h2>Webhooks</h2><p>Add <code>"webhook": "https://your.app/hook"</code> when starting a scrape. When it ends, DeepScrape POSTs <code>{"event": "scrape.finished", "scrape": {...}}</code> there, retrying a few times if it fails. Check it came from DeepScrape: the <code>X-DeepScrape-Signature</code> header is <code>sha256=</code> plus the HMAC-SHA256 of the raw body, using your key's webhook secret (shown beside the key in the dashboard).</p>
<h2>Reaching it from other devices</h2><p>By default the API answers only on this computer. To use it from other devices on your network, turn on <b>Let other devices use the API</b> in the Connect window and restart DeepScrape; other devices then use this computer's network address, and only <code>/v1</code> addresses with a key are answered. To reach it from the internet (for example from ChatGPT), put a tunnel such as Cloudflare Tunnel or ngrok in front of it, and keep your keys private.</p>
<h2>Errors</h2><p>Errors come back as <code>{"error": {"status": 404, "message": "..."}}</code> with the matching HTTP status: 400 for a bad request, 401 for a missing or wrong key, 404 for an unknown scrape, 409 when a report isn't ready, and 429 when there are too many calls.</p>
<h2>What DeepScrape will not do</h2><p>It respects robots.txt, never submits forms, never reads or stores passwords, and never gets around CAPTCHAs or bot protection. Pages behind a sign-in open a sign-in window on the computer running DeepScrape, for its owner.</p>
</body></html>`;
}

module.exports = { createApiV1 };
