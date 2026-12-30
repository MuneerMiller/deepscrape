'use strict';
// End-to-end test of DeepScrape Live: the relay on its own, then the page in a real browser against the fixture sites.
// Run: node test/live/live-test.js   (npm run test:live)
const fs = require('fs'); const os = require('os'); const path = require('path');
const { chromium } = require('playwright');
const { startSite } = require('./sites');
const { startLocal } = require('./relay-local');

let failed = 0, passed = 0;
const check = (name, ok, extra = '') => { if (ok) passed++; else failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + String(extra).slice(0, 400)}`); };

(async () => {
  const sites = {}; for (const n of ['good', 'bad', 'design', 'big', 'slow']) sites[n] = await startSite(n);
  const local = await startLocal({ relayPort: 8787, pagePort: 4790 });
  const relay = local.relayUrl;
  const call = (url, init = {}) => fetch(`${relay}/?url=${encodeURIComponent(url)}`, { ...init, headers: { origin: 'http://127.0.0.1:4790', ...(init.headers || {}) } });

  // ---- the relay ----
  {
    const r = await call(sites.good.url + 'about');
    const hdr = JSON.parse(decodeURIComponent(r.headers.get('x-headers')));
    check('relay: fetches a page with its status and headers', r.status === 200 && r.headers.get('x-status') === '200' && hdr['x-frame-options'] === 'SAMEORIGIN' && /About us/.test(await r.text()));
    const nf = await call(sites.good.url + 'nope'); check('relay: passes on a 404 as x-status', nf.headers.get('x-status') === '404');
    const img = await call(sites.good.url + 'logo.png'); check('relay: refuses to pass on images and other files', img.headers.get('x-truncated') === 'not-text' && (await img.text()) === '');
    const ck = await call(sites.bad.url); const h2 = JSON.parse(decodeURIComponent(ck.headers.get('x-headers')));
    check('relay: reports cookie flags without the cookie values', h2['set-cookie'] === undefined && JSON.parse(h2['x-cookies']).length === 2 && !JSON.stringify(h2).includes('abc'), JSON.stringify(h2));
    const other = await fetch(`${relay}/?url=${encodeURIComponent(sites.good.url)}`, { headers: { origin: 'https://evil.example' } });
    check('relay: serves no other website than DeepScrape Live', other.status === 403);
    const post = await call(sites.good.url, { method: 'POST', body: 'x' }); check('relay: GET only', post.status === 405);
    const pre = await fetch(`${relay}/`, { method: 'OPTIONS', headers: { origin: 'http://127.0.0.1:4790' } });
    check('relay: answers the browser preflight and exposes its headers', pre.status === 204 && /x-headers/.test(pre.headers.get('access-control-expose-headers')));
    for (const [u, why] of [['ftp://example.com/', 'other protocols'], ['https://user:pw@example.com/', 'user names in the address'], ['not a url', 'garbage']]) {
      const x = await call(u); check(`relay: refuses ${why}`, x.status === 400, x.status);
    }
    // The deployed relay must never reach this computer or a private network.
    globalThis.DEEPSCRAPE_RELAY_ALLOW_PRIVATE = false;
    { const x = await local.worker.fetch(new Request(`${relay}/?url=${encodeURIComponent('https://example.com:8443/')}`, { headers: { origin: 'http://127.0.0.1:4790' } })); check('relay: refuses other ports', x.status === 400, x.status); }
    for (const u of ['http://127.0.0.1/', 'http://localhost:80/', 'http://10.0.0.1/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'http://router.local/']) {
      const x = await local.worker.fetch(new Request(`${relay}/?url=${encodeURIComponent(u)}`, { headers: { origin: 'http://127.0.0.1:4790' } }));
      check(`relay: refuses the private address ${u}`, x.status === 400, x.status);
    }
    globalThis.DEEPSCRAPE_RELAY_ALLOW_PRIVATE = true;
  }

  // ---- the page, in a real browser ----
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const open = `${local.pageUrl}?relay=${encodeURIComponent(relay)}`;
  const scrape = async (url, limit = 25) => {
    await page.goto(open); await page.fill('#url', url); await page.selectOption('#limit', String(limit)); await page.click('#go');
    await page.waitForFunction(() => window.deepscrapeLive.job && window.deepscrapeLive.job.analysis, null, { timeout: 90000 });
    return page.evaluate(() => { const j = window.deepscrapeLive.job; return { pages: j.pages.map((p) => ({ url: p.url, status: p.status, title: p.title, words: p.words, a11y: p.a11y, tech: p.tech, trackers: p.trackers, emails: p.emails, phones: p.phones, mixed: p.mixed.length })), skipped: j.skipped, failed: j.failed, queue: j.queue.length, design: j.design, A: { overall: j.analysis.overall, grade: j.analysis.grade, areas: j.analysis.areas, find: j.analysis.find.map((f) => [f.title, f.sev, f.pages]), issues: Object.fromEntries(Object.entries(j.analysis.issues).map(([k, l]) => [k, l.length])), broken: j.analysis.broken.length, trackers: j.analysis.trackers, policy: j.analysis.policy } }; });
  };

  await page.goto(open);
  check('page: loads with eight example websites to try', (await page.locator('#examples button').count()) === 8);
  check('page: says it only showcases the app, which handles much larger sites', /only showcases what DeepScrape can do/.test(await page.textContent('.showcase')) && /much larger sites/.test(await page.textContent('.showcase')) && /showcase/.test(await page.textContent('footer')));
  check('page: offers the desktop app download', (await page.getAttribute('#get-the-app a.dl', 'href')) === 'https://github.com/MuneerMiller/deepscrape/releases/latest/download/DeepScrape-Setup.exe' && /Windows protected your PC/.test(await page.textContent('#get-the-app')));
  await page.fill('#url', 'not a website'); await page.click('#go');
  check('page: explains a wrong address instead of scraping', await page.isVisible('#formerr') && /full website address/.test(await page.textContent('#formerr')));

  // good site
  const g = await scrape(sites.good.url);
  check('good site: all four pages read', g.pages.length === 4 && g.pages.every((p) => p.status === 200), g.pages.map((p) => p.url + ' ' + p.status).join(', '));
  check('good site: no security findings except the missing HTTPS of a local test site', g.A.find.every(([t]) => /HTTPS/.test(t)), JSON.stringify(g.A.find));
  check('good site: accessibility 100', g.A.areas.accessibility.score === 100, JSON.stringify(g.A.areas.accessibility.basis));
  check('good site: privacy 100 (policy found, no trackers)', g.A.areas.privacy.score === 100 && /privacy/.test(g.A.policy), JSON.stringify(g.A.areas.privacy.basis));
  check('good site: search 100', g.A.areas.search.score === 100, JSON.stringify(g.A.areas.search.basis));
  check('good site: contact details found', g.pages.some((p) => p.emails.includes('hello@good.example') && p.phones.includes('+27215550100')));

  // bad site
  const b = await scrape(sites.bad.url);
  const titles = b.A.find.map(([t]) => t);
  check('bad site: robots.txt rule followed', b.skipped.some((s) => /private\/secret/.test(s.url) && /robots/.test(s.why)) && !b.pages.some((p) => /private/.test(p.url)), JSON.stringify(b.skipped));
  for (const t of ['Page can be framed by other sites', 'No X-Content-Type-Options: nosniff', 'No Referrer-Policy', 'Forms that send data over plain http', 'Scripts from other sites without an integrity check', 'Links opening new tabs without rel="noopener"', 'Cookies without Secure or HttpOnly', 'Server software version shown']) check(`bad site: finds "${t}"`, titles.includes(t), titles.join(' | '));
  const home = b.pages.find((p) => /:\d+\/$/.test(p.url));
  check('bad site: images without alt counted', home && home.a11y.imagesWithoutAlt === 4, home && home.a11y.imagesWithoutAlt);
  check('bad site: link with only an image and no alt counted as a link without text', home && home.a11y.linksWithoutText === 1, home && home.a11y.linksWithoutText);
  check('bad site: empty button, missing language, skipped headings and blocked zoom found', home && home.a11y.buttonsWithoutName === 1 && !home.a11y.lang && home.a11y.headingSkips === 1 && home.a11y.zoomBlocked);
  check('bad site: unlabelled form fields found', b.pages.reduce((s, p) => s + p.a11y.fieldsWithoutLabel, 0) === 3);
  check('bad site: trackers found with no cookie notice', b.A.trackers.includes('Google Tag Manager') && b.A.trackers.includes('Meta Pixel') && b.A.areas.privacy.basis.some((x) => /no consent/.test(x.what)), JSON.stringify(b.A.areas.privacy.basis));
  check('bad site: broken internal link found', b.A.broken === 1 && b.pages.some((p) => p.status === 404));
  check('bad site: duplicate titles, missing descriptions, several h1s and thin pages found', b.A.issues['Title shared with another page'] >= 3 && b.A.issues['Missing description'] >= 2 && b.A.issues['Several main headings'] === 1 && b.A.issues['Very little text (under 150 words)'] >= 3, JSON.stringify(b.A.issues));
  check('bad site: technology shown from headers', home && home.tech.some((t) => /Apache/.test(t)) && home.tech.some((t) => /PHP/.test(t)));
  check('bad site scores far below the good site', b.A.overall < g.A.overall - 20 && b.A.areas.security.score < g.A.areas.security.score, `${b.A.overall} vs ${g.A.overall}`);

  // design site
  const d = await scrape(sites.design.url);
  const has = (list, v) => list.some((x) => x.value === v);
  check('design: text colours from the stylesheet and inline styles', has(d.design.text, '#10223a') && has(d.design.text, '#0b7a75') && has(d.design.text, '#334455') && has(d.design.text, '#aa00ff'), JSON.stringify(d.design.text));
  check('design: background colours', has(d.design.background, '#f4f8f9') && has(d.design.background, '#ff7a1a') && has(d.design.background, '#ffffff'), JSON.stringify(d.design.background));
  check('design: fonts', has(d.design.fonts, 'Outfit') && has(d.design.fonts, 'Inter'), JSON.stringify(d.design.fonts));
  check('design: type sizes, radii and breakpoints', has(d.design.sizes, '48px') && has(d.design.sizes, '13px') && has(d.design.radii, '12px') && has(d.design.radii, '999px') && has(d.design.breakpoints, '820px') && has(d.design.breakpoints, '1240px'), JSON.stringify([d.design.sizes, d.design.radii, d.design.breakpoints]));
  check('design: the site\'s own variables', d.design.vars['--brand'] === '#0b7a75' && d.design.vars['--radius'] === '12px', JSON.stringify(d.design.vars));
  check('design: a missing robots.txt allows everything', d.skipped.length === 0);
  check('design: broken privacy link reported', d.A.broken === 1);

  // exports from the design scrape
  await page.click('[data-tab=export]');
  const dl = async (x) => { const [file] = await Promise.all([page.waitForEvent('download'), page.click(`[data-x=${x}]`)]); const p = path.join(os.tmpdir(), file.suggestedFilename()); await file.saveAs(p); return { name: file.suggestedFilename(), text: fs.readFileSync(p, 'utf8') }; };
  const md = await dl('md'); check('export: Markdown report with the showcase note, scores, deductions, headers, design and pages', /^# 127\.0\.0\.1: DeepScrape Live report/.test(md.text) && /only showcases what the DeepScrape app can do/.test(md.text) && /## Scores: \d+ out of 100/.test(md.text) && /## Security headers, page by page/.test(md.text) && /Fonts: .*Outfit/.test(md.text), md.text.slice(0, 300));
  const csv = await dl('csv'); check('export: CSV page list opens in Excel (BOM, header row, one row per page)', csv.text.charCodeAt(0) === 0xfeff && csv.text.split('\r\n').length === d.pages.length + 1 && /"HSTS"|HSTS/.test(csv.text.split('\r\n')[0]));
  const js = await dl('json'); const data = JSON.parse(js.text); check('export: JSON with scores, findings, design and pages', data.scores.overall === d.A.overall && data.pages.length === d.pages.length && data.design.vars['--brand'] === '#0b7a75');
  const css = await dl('css'); check('export: design tokens CSS', /--color-text-1: /.test(css.text) && /--font-1: Outfit;/.test(css.text) && /--brand: #0b7a75;/.test(css.text), css.text.slice(0, 300));
  const ng = await dl('nginx'); check('export: security header settings for nginx and Apache', /add_header X-Frame-Options "SAMEORIGIN" always;/.test(ng.text) && /Header always set/.test(ng.text), ng.text.slice(0, 300));

  // every tab draws
  for (const t of ['overview', 'security', 'design', 'accessibility', 'search', 'speed', 'privacy', 'pages', 'tech', 'export']) { await page.click(`.tabs [data-tab=${t}]`); check(`tab draws: ${t}`, (await page.locator('#panel').innerText()).length > 20); }

  // limit
  const big = await scrape(sites.big.url, 10);
  check('page limit: stops at 10 pages and reports what is left', big.pages.length === 10 && big.queue > 50, `${big.pages.length} pages, ${big.queue} queued`);

  // stop
  await page.goto(open); await page.fill('#url', sites.slow.url.replace(/\/$/, '') + '/'); await page.click('#go');
  await page.waitForTimeout(800); await page.click('#stop');
  await page.waitForFunction(() => !document.querySelector('#progress').classList.contains('on'), null, { timeout: 10000 }).catch(() => {});
  check('stop: the stop button ends a scrape', !(await page.locator('#progress').evaluate((e) => e.classList.contains('on'))));

  // relay down
  await page.goto(`${local.pageUrl}?relay=${encodeURIComponent('http://127.0.0.1:9')}`); await page.fill('#url', 'https://example.com'); await page.click('#go');
  await page.waitForFunction(() => !document.querySelector('#formerr').hidden, null, { timeout: 20000 }).catch(() => {});
  check('relay down: the page says so instead of hanging', /relay could not be reached/.test(await page.textContent('#formerr')));

  // phone width
  await page.setViewportSize({ width: 360, height: 760 }); await page.goto(open);
  check('phone width: nothing is wider than the screen', await page.evaluate(() => document.documentElement.scrollWidth <= 360));
  check('no script errors on the page', errors.length === 0, errors.join(' | '));

  await browser.close(); local.close(); Object.values(sites).forEach((s) => s.server.close());
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
