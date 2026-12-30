'use strict';
// Public API test (/v1): keys, scrapes, pages, search, reports, MCP over HTTP, webhooks with signatures,
// and the rules on who may call what (no key, a revoked key, another device, the dashboard's own /api).
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http'); const crypto = require('crypto');
const { spawn } = require('child_process');
const startSite = require('./server');
process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });

(async () => {
  const { url: siteUrl } = await startSite();
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'deepscrape-api-'));
  const port = 4800 + Math.floor(Math.random() * 90);
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), '--no-open', '--port', port, '--data', data], { stdio: ['ignore', 'ignore', 'inherit'] });
  process.on('exit', () => { try { srv.kill('SIGKILL'); } catch { /* gone */ } });
  const base = `http://localhost:${port}`;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base + '/api/health')).ok) break; } catch { /* starting */ } await new Promise((r) => setTimeout(r, 250)); }

  let fail = 0; const check = (n, ok, x = '') => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + x}`); };
  const call = async (p, { key, method = 'GET', body, headers = {} } = {}) => {
    const r = await fetch(base + p, { method, headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: r.status, json, text, headers: r.headers };
  };
  // A request that looks like it came from another device (its Host is not this computer).
  const asRemote = (p, key) => new Promise((resolve) => { const q = http.request({ host: '127.0.0.1', port, path: p, headers: { host: 'deepscrape.example.org', ...(key ? { authorization: 'Bearer ' + key } : {}) } }, (r) => { let b = ''; r.on('data', (d) => { b += d; }); r.on('end', () => resolve({ status: r.statusCode, body: b })); }); q.end(); });

  // Webhook receiver
  const hooks = [];
  const hookSrv = http.createServer((q, r) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { hooks.push({ headers: q.headers, body: b }); r.end('ok'); }); });
  await new Promise((r) => hookSrv.listen(0, '127.0.0.1', r));

  try {
    // --- public parts and refusals ---
    const info = await call('/v1'); check('GET /v1 answers without a key', info.status === 200 && info.json.openapi.endsWith('/v1/openapi.json'), info.text);
    const spec = await call('/v1/openapi.json'); check('OpenAPI description is valid JSON with the scrape operations', spec.status === 200 && spec.json.openapi === '3.1.0' && !!spec.json.paths['/v1/scrapes'].post && !!spec.json.paths['/v1/scrapes/{id}/report'].get);
    const ops = Object.values(spec.json.paths).flatMap((x) => Object.values(x).map((o) => o.operationId)); check('every operation has a unique id (needed by ChatGPT actions)', ops.every(Boolean) && new Set(ops).size === ops.length, ops.join(','));
    const docs = await call('/v1/docs'); check('API guide page is served', docs.status === 200 && /DeepScrape API/.test(docs.text) && /Webhooks/.test(docs.text));
    check('no key: 401 with a helpful message', (await call('/v1/scrapes')).status === 401);
    check('wrong key: 401', (await call('/v1/scrapes', { key: 'ds_wrong' })).status === 401);
    const pre = await call('/v1/scrapes', { method: 'OPTIONS', headers: { origin: 'https://someapp.example', 'access-control-request-method': 'POST' } });
    check('browser apps can call it (CORS preflight)', pre.status === 204 && pre.headers.get('access-control-allow-origin') === '*');

    // --- keys, made from the dashboard ---
    const made = (await call('/api/keys', { method: 'POST', body: { name: 'Test app' } })).json;
    check('a key is made and shown once', /^ds_[\w-]{20,}$/.test(made.key || ''), JSON.stringify(made));
    const listed = (await call('/api/keys')).json;
    check('the key list shows the start of the key, never the whole key', listed.keys.length === 1 && !JSON.stringify(listed).includes(made.key));
    const settingsFile = fs.readFileSync(path.join(data, 'settings.json'), 'utf8');
    check('only a hash of the key is stored', !settingsFile.includes(made.key) && settingsFile.includes(crypto.createHash('sha256').update(made.key).digest('hex')));
    const key = made.key;
    const remoteDash = await asRemote('/api/jobs', key); check('another device cannot use the dashboard, even with a key', remoteDash.status === 403, String(remoteDash.status));
    const remoteNoKey = await asRemote('/v1/scrapes'); check('another device without a key is refused', remoteNoKey.status === 401, String(remoteNoKey.status));
    const remoteOk = await asRemote('/v1/scrapes', key); check('another device with a key can use the API', remoteOk.status === 200, remoteOk.body.slice(0, 200));

    // --- a scrape through the API, with a webhook ---
    check('bad request: no url', (await call('/v1/scrapes', { key, method: 'POST', body: {} })).status === 400);
    check('bad request: unknown scope', (await call('/v1/scrapes', { key, method: 'POST', body: { url: siteUrl, scope: 'everything' } })).status === 400);
    const started = await call('/v1/scrapes', { key, method: 'POST', body: { url: siteUrl, maxPages: 8, speed: 'fast', webhook: `http://127.0.0.1:${hookSrv.address().port}/hook` } });
    check('POST /v1/scrapes starts a scrape (202 with its address)', started.status === 202 && !!started.json.id && started.headers.get('location') === `/v1/scrapes/${started.json.id}`, started.text);
    const id = started.json.id;
    let s; for (let i = 0; i < 240; i++) { s = (await call(`/v1/scrapes/${id}`, { key })).json; if (s.finished) break; await new Promise((r) => setTimeout(r, 1000)); }
    check('the scrape finishes and reports pages and scores', s.finished && !!s.finishedAt && s.pages >= 2 && s.scores && typeof s.scores.overall === 'number' && !!s.scores.areas.security, JSON.stringify(s).slice(0, 300));
    const list = (await call('/v1/scrapes?limit=5', { key })).json; check('it is listed', list.scrapes.some((x) => x.id === id));
    const pages = (await call(`/v1/scrapes/${id}/pages?limit=3`, { key })).json;
    check('pages are listed, with paging', pages.total >= 2 && pages.pages.length <= 3 && !!pages.pages[0].id, JSON.stringify(pages).slice(0, 300));
    const pg = (await call(`/v1/scrapes/${id}/pages/${encodeURIComponent(pages.pages[0].id)}`, { key })).json;
    check('one page comes back as Markdown text', typeof pg.markdown === 'string' && pg.markdown.length > 20, JSON.stringify(pg).slice(0, 200));
    const det = (await call(`/v1/scrapes/${id}/pages/${encodeURIComponent(pages.pages[0].id)}?part=details`, { key })).json;
    check('its details come back too', Array.isArray(det.links) && 'title' in det);
    const word = (pg.markdown.match(/[A-Za-z]{6,}/) || ['Welcome'])[0];
    const found = (await call(`/v1/scrapes/${id}/search?q=${encodeURIComponent(word)}`, { key })).json; check('search finds text from the pages', found.total >= 1, JSON.stringify(found).slice(0, 200));
    const rep = await call(`/v1/scrapes/${id}/report?topic=security&format=md`, { key }); check('a security report comes back as Markdown', rep.status === 200 && /secur/i.test(rep.text) && rep.text.length > 200, rep.text.slice(0, 200));
    const pdf = await fetch(`${base}/v1/scrapes/${id}/report?topic=scorecard&format=pdf`, { headers: { authorization: 'Bearer ' + key } });
    const pdfBuf = Buffer.from(await pdf.arrayBuffer()); check('a report comes back as a PDF file', pdf.status === 200 && pdfBuf.slice(0, 4).toString() === '%PDF', String(pdf.status));
    check('unknown scrape: 404', (await call('/v1/scrapes/nope123', { key })).status === 404);
    check('unknown topic: 400', (await call(`/v1/scrapes/${id}/report?topic=gossip`, { key })).status === 400);

    for (let i = 0; i < 40 && !hooks.length; i++) await new Promise((r) => setTimeout(r, 250));
    const hook = hooks[0];
    check('the webhook was called when the scrape ended', !!hook && JSON.parse(hook.body).event === 'scrape.finished' && JSON.parse(hook.body).scrape.id === id, hook ? hook.body.slice(0, 200) : 'none');
    const secret = listed.keys[0].webhookSecret;
    check('the webhook is signed with the key\'s webhook secret', !!hook && hook.headers['x-deepscrape-signature'] === 'sha256=' + crypto.createHmac('sha256', secret).update(hook.body).digest('hex'));

    // --- MCP over HTTP ---
    const rpc = (msg) => call('/v1/mcp', { key, method: 'POST', body: msg });
    const init = (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } })).json;
    check('MCP initialize over HTTP', init.result && init.result.serverInfo.name === 'deepscrape');
    const tl = (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json.result.tools.map((t) => t.name);
    check('MCP tools listed, without saving files on this computer', tl.includes('scrape_website') && tl.includes('get_page') && !tl.includes('export_scrape'), tl.join(','));
    const got = (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_scrape', arguments: { id } } })).json;
    check('MCP tool call returns the scrape', !got.result.isError && got.result.content[0].text.includes(id), JSON.stringify(got).slice(0, 300));
    const blocked = (await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'export_scrape', arguments: { topic: 'security', folder: '/tmp' } } })).json;
    check('MCP over HTTP refuses to save files on this computer', !!blocked.error, JSON.stringify(blocked));
    const note = await call('/v1/mcp', { key, method: 'POST', body: { jsonrpc: '2.0', method: 'notifications/initialized' } }); check('MCP notifications get 202', note.status === 202);
    check('MCP needs a key too', (await call('/v1/mcp', { method: 'POST', body: { jsonrpc: '2.0', id: 1, method: 'tools/list' } })).status === 401);

    // --- stop, delete, revoke ---
    const del = await call(`/v1/scrapes/${id}`, { key, method: 'DELETE' }); check('a scrape can be deleted', del.status === 200 && (await call(`/v1/scrapes/${id}`, { key })).status === 404);
    await call(`/api/keys/${listed.keys[0].id}`, { method: 'DELETE' });
    check('a removed key stops working at once', (await call('/v1/scrapes', { key })).status === 401);
  } finally { hookSrv.close(); srv.kill(); }
  console.log(fail ? `\n${fail} failed` : '\nAll API checks passed');
  process.exit(fail ? 1 : 0);
})();
