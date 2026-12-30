'use strict';
// Large-site stress test: scrape the built-in timing site with thousands of pages and check that every page is read,
// nothing crashes, memory stays bounded and the results stay readable.
//   node tools/stress.js [--pages 3000] [--speed fast] [--out stress-result.json]
const fs = require('fs'); const os = require('os'); const path = require('path');
const startBenchSite = require('../test/bench-site');
const { Crawl } = require('../lib/crawler');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('pages', 3000));

(async () => {
  const site = await startBenchSite({ pages: N, latency: 20 });
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-stress-'));
  const crawl = new Crawl(site.url, { out, maxPages: N + 1, speed: arg('speed', 'fast'), interactive: false, wellKnown: false });
  let peak = 0, samples = []; const t0 = Date.now(); let lastPages = 0;
  crawl.on('stats', (s) => { lastPages = s.pages || lastPages; });
  const tick = setInterval(() => { const m = process.memoryUsage().rss; peak = Math.max(peak, m); if (samples.length < 2000) samples.push([Math.round((Date.now() - t0) / 1000), lastPages, Math.round(m / 1048576)]); }, 5000);
  let error = null; try { await crawl.run(); } catch (e) { error = e.message; }
  clearInterval(tick); site.server.close();
  const secs = (Date.now() - t0) / 1000;
  const pages = fs.readFileSync(path.join(out, 'pages.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const site_ = JSON.parse(fs.readFileSync(path.join(out, 'site.json'), 'utf8'));
  const du = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? du(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
  // Memory in the second half of the run should not keep climbing: compare the average of its first and last quarter.
  const half = samples.slice(Math.floor(samples.length / 2)); const q = Math.max(1, Math.floor(half.length / 4));
  const avg = (a) => a.reduce((x, s) => x + s[2], 0) / a.length; const growth = half.length > 4 ? Math.round(avg(half.slice(-q)) - avg(half.slice(0, q))) : 0;
  const result = {
    asked: N + 1, read: pages.length, errors: pages.filter((p) => p.error).length, crashed: error, minutes: Math.round(secs / 6) / 10, pagesPerMinute: Math.round(pages.length / secs * 60),
    peakRssMb: Math.round(peak / 1048576), rssGrowthSecondHalfMb: growth, outputMb: Math.round(du(out) / 1048576), scores: site_.scores ? site_.scores.overall : null,
    selfCheck: site_.selfCheck ? `${site_.selfCheck.pagesInAgreement}/${site_.selfCheck.pagesChecked} at ${site_.selfCheck.averageCoverage}%` : null, memoryTrail: samples.filter((_, i) => i % 6 === 0),
  };
  result.pass = !error && result.read === result.asked && result.errors === 0 && result.rssGrowthSecondHalfMb < 400;
  fs.writeFileSync(arg('out', 'stress-result.json'), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ...result, memoryTrail: undefined }, null, 2));
  fs.rmSync(out, { recursive: true, force: true });
  process.exit(result.pass ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
