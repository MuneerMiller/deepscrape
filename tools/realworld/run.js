'use strict';
// Real-world test run: scrape real websites with the real engine and flag anything that goes wrong, then measure each
// site with established checkers (Lighthouse, axe, Mozilla Observatory) so DeepScrape's scores can be calibrated.
//
//   node tools/realworld/run.js [--shard 1/4] [--pages 15] [--out results] [--only example.com]
//
// Needs internet. Lighthouse and axe-core are optional extras (npm i --no-save lighthouse axe-core); without them those
// columns are left empty. Writes <out>/shard-N.json.
const fs = require('fs'); const os = require('os'); const path = require('path');
const { execFile } = require('child_process');
const { chromium } = require('playwright');
const { Crawl } = require('../../lib/crawler');

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const [shard, shards] = String(arg('shard', '1/1')).split('/').map(Number);
const PAGES = Number(arg('pages', 15));
const OUT = path.resolve(arg('out', 'realworld-results'));
const ONLY = arg('only', '');
const SITE_LIMIT_MS = Number(arg('site-minutes', 7)) * 60000;   // a site taking longer than this counts as a hang
const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'sites.json'), 'utf8')).sites;
const sites = arg('url') ? [{ url: arg('url'), kind: 'given on the command line', expect: 'ok' }] : all.filter((s, i) => (ONLY ? s.url.includes(ONLY) : i % shards === shard - 1));
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const optional = (name) => { try { return require(name); } catch { return null; } };

// ---- 1. DeepScrape itself ----
async function deepscrape(site) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ds-real-'));
  const crawl = new Crawl(site.url, { out, maxPages: PAGES, speed: 'gentle', interactive: false, selfCheck: true });
  const logs = []; crawl.on('log', (m) => { if (logs.length < 400) logs.push(String(m).slice(0, 300)); });
  const t0 = Date.now(); let error = null, hung = false, summary = null;
  const memPeak = { rss: 0 }; const mem = setInterval(() => { memPeak.rss = Math.max(memPeak.rss, process.memoryUsage().rss); }, 1000);
  try {
    summary = await Promise.race([crawl.run(), new Promise((_, rej) => setTimeout(() => { hung = true; rej(new Error(`still running after ${SITE_LIMIT_MS / 60000} minutes`)); }, SITE_LIMIT_MS))]);
  } catch (e) { error = e; if (hung) { crawl.stop(); await new Promise((r) => setTimeout(r, 15000)); } }
  clearInterval(mem);
  let site_ = null, pages = [];
  try { site_ = JSON.parse(fs.readFileSync(path.join(out, 'site.json'), 'utf8')); } catch { /* no summary written */ }
  try { pages = fs.readFileSync(path.join(out, 'pages.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { /* none */ }
  const s = site_ || summary || {};
  const words = pages.reduce((a, p) => a + (p.wordCount || 0), 0);
  const okPages = pages.filter((p) => !p.error && p.kind !== 'file' && p.status && p.status < 400);   // files opened directly (images, PDFs) have no words to count
  const r = {
    seconds: Math.round((Date.now() - t0) / 1000), hung, crashed: !!error && !hung, error: error ? String(error.message || error).split('\n')[0] : null,
    pages: pages.length, okPages: okPages.length, words, emptyPages: okPages.filter((p) => !p.wordCount).length,
    statuses: Object.entries(pages.reduce((m, p) => { const k = p.error ? 'error' : String(p.status); m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => `${k}:${v}`).join(' '),
    needSignIn: (s.needSignIn || []).length, robotsSkipped: (s.skipped && s.skipped.robots) ? s.skipped.robots.length : (s.stats && s.stats.robotsBlocked) || 0,
    selfCheck: s.selfCheck ? { checked: s.selfCheck.pagesChecked, agree: s.selfCheck.pagesInAgreement, coverage: s.selfCheck.averageCoverage, differing: (s.selfCheck.differing || []).slice(0, 3) } : null,
    scores: s.scores ? { overall: s.scores.overall, ...Object.fromEntries(Object.entries(s.scores.areas).map(([k, v]) => [k, v.score])) } : null,
    topDeductions: s.scores ? Object.fromEntries(Object.entries(s.scores.areas).map(([k, v]) => [k, v.basis.slice(0, 3).map((b) => `${b.what} (-${b.points})`)])) : null,
    technologies: (s.technologies || []).map((t) => t.name).slice(0, 12),
    peakRssMb: Math.round(memPeak.rss / 1048576), lastLog: logs.slice(-6),
  };
  // What counts as a problem worth a human's look.
  const flags = [];
  if (r.hung) flags.push('hang'); if (r.crashed) flags.push('crash');
  if (!r.okPages && site.expect !== 'blocked') flags.push('no pages read');
  if (r.okPages && !r.words) flags.push('pages read but no text');
  if (r.emptyPages && r.emptyPages >= Math.max(2, r.okPages / 2)) flags.push(`${r.emptyPages} of ${r.okPages} pages without text`);
  if (r.selfCheck && r.selfCheck.coverage < 95) flags.push(`accuracy check ${r.selfCheck.coverage}%`);
  if (!r.scores && r.okPages) flags.push('no scores');
  if (r.okPages && r.okPages < Math.min(PAGES, 3) && site.expect === 'ok' && !/one tiny|one long|single/.test(site.kind)) flags.push(`only ${r.okPages} page(s)`);
  r.flags = flags;
  fs.rmSync(out, { recursive: true, force: true });
  return r;
}

// ---- 2. Lighthouse on the start page ----
function lighthouse(url) {
  const bin = (() => { try { return require.resolve('lighthouse/cli/index.js'); } catch { return null; } })();
  if (!bin) return Promise.resolve(null);
  const file = path.join(os.tmpdir(), `lh-${Date.now()}.json`);
  return new Promise((resolve) => {
    execFile(process.execPath, [bin, url, '--quiet', '--output=json', `--output-path=${file}`, '--only-categories=performance,accessibility,best-practices,seo', '--chrome-flags=--headless=new --no-sandbox', '--max-wait-for-load=45000'], { timeout: 180000, env: { ...process.env, CHROME_PATH: process.env.CHROME_PATH || chromium.executablePath() } }, () => {
      try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); fs.rmSync(file, { force: true }); const c = j.categories || {}; const sc = (k) => (c[k] && c[k].score != null ? Math.round(c[k].score * 100) : null); resolve({ performance: sc('performance'), accessibility: sc('accessibility'), bestPractices: sc('best-practices'), seo: sc('seo'), lcpMs: Math.round(((j.audits || {})['largest-contentful-paint'] || {}).numericValue || 0) || null }); } catch { resolve(null); }
    });
  });
}

// ---- 3. axe-core on the start page ----
async function axe(browser, url) {
  const src = (() => { try { return require.resolve('axe-core/axe.min.js'); } catch { return null; } })();
  if (!src) return null;
  const page = await browser.newPage();
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 45000 }); await page.waitForTimeout(1500);
    await page.addScriptTag({ path: src });
    const res = await page.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ['violations'] }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })); });
    const by = (i) => res.filter((v) => v.impact === i).reduce((a, v) => a + v.nodes, 0);
    // One number like the others: 100 minus weighted problems (critical 10, serious 5, moderate 2, minor 1 per rule, capped).
    const W = { critical: 10, serious: 5, moderate: 2, minor: 1 };
    const score = Math.max(0, 100 - res.reduce((a, v) => a + (W[v.impact] || 1) * Math.min(3, 1 + Math.log10(v.nodes)), 0));
    return { rules: res.length, critical: by('critical'), serious: by('serious'), moderate: by('moderate'), minor: by('minor'), score: Math.round(score), top: res.sort((a, b) => (W[b.impact] || 0) - (W[a.impact] || 0)).slice(0, 5).map((v) => `${v.id} (${v.impact}, ${v.nodes})`) };
  } catch (e) { return { error: e.message.split('\n')[0] }; } finally { await page.close().catch(() => {}); }
}

// ---- 4. Mozilla Observatory (security headers) ----
async function observatory(url) {
  const host = new URL(url).hostname;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`https://observatory-api.mdn.mozilla.net/api/v2/scan?host=${encodeURIComponent(host)}`, { method: 'POST', signal: AbortSignal.timeout(60000) });
      const j = await r.json();
      if (j && j.grade) return { grade: j.grade, score: j.score, testsFailed: j.tests_failed, testsPassed: j.tests_passed };
      if (j && j.error) return { error: String(j.error).slice(0, 120) };
    } catch (e) { if (attempt === 2) return { error: e.message.split('\n')[0] }; }
    await new Promise((res) => setTimeout(res, 20000));
  }
  return null;
}

(async () => {
  const browser = optional('axe-core') ? await chromium.launch() : null;
  const results = [];
  for (const site of sites) {
    log(`[${results.length + 1}/${sites.length}] ${site.url} (${site.kind})`);
    const ds = await deepscrape(site);
    log(`   DeepScrape: ${ds.pages} pages in ${ds.seconds}s, overall ${ds.scores ? ds.scores.overall : '-'}${ds.flags.length ? ', FLAGS: ' + ds.flags.join('; ') : ''}`);
    const [lh, ax, ob] = await Promise.all([lighthouse(site.url), browser ? axe(browser, site.url) : null, observatory(site.url)]);
    log(`   Lighthouse a11y ${lh ? lh.accessibility : '-'} perf ${lh ? lh.performance : '-'} | axe ${ax && ax.score != null ? ax.score : '-'} | Observatory ${ob && ob.grade ? ob.grade + ' ' + ob.score : '-'}`);
    results.push({ ...site, deepscrape: ds, lighthouse: lh, axe: ax, observatory: ob });
    fs.writeFileSync(path.join(OUT, `shard-${shard}.json`), JSON.stringify({ shard, shards, pages: PAGES, node: process.version, platform: process.platform, finished: new Date().toISOString(), results }, null, 2));
  }
  if (browser) await browser.close();
  log(`Done: ${results.length} sites, ${results.filter((r) => r.deepscrape.flags.length).length} flagged.`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
