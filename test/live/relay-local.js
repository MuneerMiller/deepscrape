'use strict';
// Runs the relay (relay/worker.mjs) and the live page (docs/) on this computer, for testing.
//   node test/live/relay-local.js        then open http://127.0.0.1:4790/?relay=http://127.0.0.1:8787
// The local relay may reach addresses on this computer, so the fixture sites can be tested; the deployed one may not.
const http = require('http'); const fs = require('fs'); const path = require('path'); const { pathToFileURL } = require('url');
const DOCS = path.join(__dirname, '..', '..', 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };

async function startLocal({ relayPort = 8787, pagePort = 4790, allowPrivate = true } = {}) {
  globalThis.DEEPSCRAPE_RELAY_ALLOW_PRIVATE = allowPrivate;
  const worker = (await import(pathToFileURL(path.join(__dirname, '..', '..', 'relay', 'worker.mjs')).href)).default;
  const relay = http.createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(`http://127.0.0.1:${relayPort}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) });
    try {
      const out = await worker.fetch(request);
      res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });
  const pages = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); const f = path.join(DOCS, p.endsWith('/') ? p + 'index.html' : p);
    if (!f.startsWith(DOCS) || !fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => relay.listen(relayPort, '127.0.0.1', r)); await new Promise((r) => pages.listen(pagePort, '127.0.0.1', r));
  return { relay, pages, relayUrl: `http://127.0.0.1:${relayPort}`, pageUrl: `http://127.0.0.1:${pagePort}/`, worker, close: () => { relay.close(); pages.close(); } };
}
module.exports = { startLocal };
if (require.main === module) startLocal().then((s) => console.log(`Live page: ${s.pageUrl}?relay=${s.relayUrl}\nRelay:     ${s.relayUrl}`));
