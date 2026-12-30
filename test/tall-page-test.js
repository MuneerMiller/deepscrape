'use strict';
// A very long page (like a 57,000-pixel changelog) used to freeze the tab during the full-page screenshot and take minutes.
// It must now be captured quickly, from the top, with a note saying the picture is cut off.
const http = require('http'); const fs = require('fs'); const os = require('os'); const path = require('path');
const { Crawl } = require('../lib/crawler.js');

const rows = Array.from({ length: 3000 }, (_, i) => `<p>Change ${i + 1}: something was fixed in this release, with a <a href="#c${i}">link</a>.</p>`).join('\n');
const HTML = `<!doctype html><html lang="en"><head><title>Very long changelog</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="font:16px/1.6 sans-serif;margin:2em">${rows}</body></html>`;

(async () => {
  let failed = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); if (!ok) failed++; };
  const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(HTML); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-tall-'));
  try {
    const t0 = Date.now();
    const crawl = new Crawl(`http://127.0.0.1:${server.address().port}/`, { out, maxPages: 1, speed: 'fast', interactive: false, selfCheck: false, maxDepth: 0, robots: false });
    await crawl.run();
    const seconds = (Date.now() - t0) / 1000;
    const page = fs.readFileSync(path.join(out, 'pages.jsonl'), 'utf8').trim().split('\n').map(JSON.parse)[0];
    check('the very long page is scraped in under a minute', seconds < 60, `${seconds}s`);
    check('screenshot step takes under 15 seconds', (page.timings || {}).screenshot < 15000, JSON.stringify(page.timings));
    check('phone view takes under 15 seconds', (page.timings || {}).phoneView < 15000, JSON.stringify(page.timings));
    check('desktop screenshot saved', !!page.screenshot && fs.existsSync(path.join(out, page.screenshot)));
    check('phone screenshot saved', !!page.screenshotMobile && fs.existsSync(path.join(out, page.screenshotMobile)));
    check('the report says the screenshot shows only the top of the page', (page.notes || []).some((n) => /top 16,000 pixels/.test(n)), JSON.stringify(page.notes));
    check('the text of the whole page was still read', (page.wordCount || 0) > 30000 || /Change 3000/.test(fs.readFileSync(path.join(out, path.dirname(page.screenshot), 'content.md'), 'utf8')), String(page.wordCount));
  } finally { server.close(); }
  console.log(failed ? `\n${failed} failed` : '\nAll long-page checks passed');
  process.exit(failed ? 1 : 0);
})();
