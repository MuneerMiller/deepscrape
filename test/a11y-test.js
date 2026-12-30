'use strict';
// Accessibility counts should match what a visitor can reach, like axe does:
// hidden menus, aria-hidden parts and see-through backgrounds must not be counted as problems.
const http = require('http');
const { chromium } = require('playwright');
const extractInPage = require('../lib/extract.js');
const { scorecard } = require('../lib/scores.js');

const HTML = `<!doctype html><html lang="en"><head><title>a11y</title></head><body style="background:#fff;color:#111">
<main>
  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" id="counted-1">
  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" alt="">
  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" role="presentation">
  <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" aria-label="Logo">
  <div style="display:none"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40"><a href="/x"></a><button></button><input type="text"><p style="color:#eee">hidden pale text</p></div>
  <div aria-hidden="true"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40"><a href="/y"></a></div>
  <a href="/z" id="counted-2"></a>
  <button id="counted-3"></button>
  <input type="text" id="counted-4">
  <input type="search" placeholder="Search the site">
  <label>Name <input type="text"></label>
  <p style="color:#ddd">pale text on white</p>
  <div style="background:rgba(0,0,0,.4)"><p style="color:#666">over a see-through panel</p></div>
  <p style="color:#222">plenty of contrast</p>
</main></body></html>`;

(async () => {
  let failed = 0; const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + extra}`); if (!ok) failed++; };
  const server = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(HTML); });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const data = await page.evaluate(extractInPage);
    const a = data.accessibility;
    check('only the visible image with no alt is counted', a.imagesWithoutDescription === 1, String(a.imagesWithoutDescription));
    check('only the visible empty link is counted', a.linksWithoutText === 1, String(a.linksWithoutText));
    check('only the visible empty button is counted', a.buttonsWithoutName === 1, String(a.buttonsWithoutName));
    check('only the visible unlabelled field is counted (placeholder and wrapping label accepted)', a.fieldsWithoutLabel === 1, String(a.fieldsWithoutLabel));
    check('pale text counted once; hidden text and see-through backgrounds skipped', a.lowContrastText === 1, JSON.stringify(a.lowContrastExamples));

    const none = scorecard({ pages: [], perspectives: { security: { findings: [] } }, issues: {} });
    check('nothing is scored when no pages could be read', none.overall == null && Object.keys(none.areas).length === 0, JSON.stringify(none));
    const files = scorecard({ pages: [{ kind: 'file', status: 200, contentType: 'image/webp' }], perspectives: { security: { findings: [] } }, issues: {} });
    check('files alone are not scored as pages', files.overall == null, JSON.stringify(files));
  } finally { await browser.close(); server.close(); }
  console.log(failed ? `\n${failed} failed` : '\nAll accessibility checks passed');
  process.exit(failed ? 1 : 0);
})();
