'use strict';
// Joins the shard results of a real-world test run into one report: what broke, and how DeepScrape's scores line up
// with Lighthouse, axe and Mozilla Observatory.   node tools/realworld/report.js <results folder> [out.md]
const fs = require('fs'); const path = require('path');
const dir = path.resolve(process.argv[2] || 'realworld-results');
const outMd = process.argv[3] || path.join(dir, 'report.md');
const shards = fs.readdirSync(dir).filter((f) => /^shard-\d+\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const R = shards.flatMap((s) => s.results);
const meta = shards[0] || {};

// Spearman rank correlation: +1 means both rank the sites in the same order, 0 no relation, -1 opposite.
function rank(v) { const idx = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]); const r = Array(v.length); for (let i = 0; i < idx.length;) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; for (let k = i; k <= j; k++) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; } return r; }
function spearman(a, b) { const n = a.length; if (n < 4) return null; const ra = rank(a), rb = rank(b); const ma = ra.reduce((x, y) => x + y, 0) / n, mb = rb.reduce((x, y) => x + y, 0) / n; let num = 0, da = 0, db = 0; for (let i = 0; i < n; i++) { num += (ra[i] - ma) * (rb[i] - mb); da += (ra[i] - ma) ** 2; db += (rb[i] - mb) ** 2; } return da && db ? num / Math.sqrt(da * db) : null; }
const PAIRS = [
  ['Security', 'security', 'Mozilla Observatory', (r) => r.observatory && typeof r.observatory.score === 'number' ? Math.min(100, r.observatory.score) : null],
  ['Accessibility', 'accessibility', 'Lighthouse accessibility', (r) => r.lighthouse && r.lighthouse.accessibility],
  ['Accessibility', 'accessibility', 'axe-core', (r) => r.axe && typeof r.axe.score === 'number' ? r.axe.score : null],
  ['Speed', 'speed', 'Lighthouse performance', (r) => r.lighthouse && r.lighthouse.performance],
  ['Search', 'search', 'Lighthouse SEO', (r) => r.lighthouse && r.lighthouse.seo],
];
const calib = PAIRS.map(([label, key, other, get]) => {
  const rows = R.filter((r) => r.deepscrape.scores && r.deepscrape.scores[key] != null && get(r) != null).map((r) => ({ url: r.url, ds: r.deepscrape.scores[key], ref: get(r) }));
  const rho = spearman(rows.map((x) => x.ds), rows.map((x) => x.ref));
  const dr = rank(rows.map((x) => x.ds)), rr = rank(rows.map((x) => x.ref));
  const apart = rows.map((x, i) => ({ ...x, gap: Math.abs(dr[i] - rr[i]) })).sort((a, b) => b.gap - a.gap).slice(0, 4);
  const mad = rows.length ? Math.round(rows.reduce((a, x) => a + Math.abs(x.ds - x.ref), 0) / rows.length) : null;
  return { label, key, other, n: rows.length, rho: rho == null ? null : Math.round(rho * 100) / 100, mad, apart };
});
const verdict = (rho) => rho == null ? 'not enough data' : rho >= 0.7 ? 'strong agreement' : rho >= 0.4 ? 'moderate agreement' : rho >= 0.15 ? 'weak agreement' : 'no real agreement';

const flagged = R.filter((r) => r.deepscrape.flags.length);
const L = [];
L.push(`# DeepScrape real-world test run`, '', `${R.length} real websites, up to ${meta.pages} pages each, ${meta.platform || ''} ${meta.node || ''}, finished ${meta.finished || ''}.`, '');
const c = (f) => R.filter(f).length;
L.push('## Robustness', '', `| Result | Sites |`, `| --- | --- |`,
  `| Read cleanly, nothing flagged | ${c((r) => !r.deepscrape.flags.length)} |`, `| Hung (over the time limit) | ${c((r) => r.deepscrape.hung)} |`, `| Crashed | ${c((r) => r.deepscrape.crashed)} |`,
  `| Read no pages | ${c((r) => !r.deepscrape.okPages)} (of which expected, bot-protected: ${c((r) => !r.deepscrape.okPages && r.expect === 'blocked')}) |`, `| Other flags | ${c((r) => r.deepscrape.flags.length && !r.deepscrape.hung && !r.deepscrape.crashed && r.deepscrape.okPages)} |`, '');
if (flagged.length) { L.push('### Flagged', '', '| Site | What it tests | Flags | Pages | Statuses | Last log lines |', '| --- | --- | --- | --- | --- | --- |'); for (const r of flagged) L.push(`| ${r.url} | ${r.kind} | ${r.deepscrape.flags.join('; ')} | ${r.deepscrape.okPages}/${r.deepscrape.pages} | ${r.deepscrape.statuses} | ${(r.deepscrape.error ? r.deepscrape.error + ' / ' : '') + r.deepscrape.lastLog.slice(-2).join(' / ').replace(/\|/g, '/').slice(0, 220)} |`); L.push(''); }
const acc = R.filter((r) => r.deepscrape.selfCheck);
L.push('## Accuracy check', '', acc.length ? `On ${acc.length} sites a sample of pages was re-read slowly: ${acc.filter((r) => r.deepscrape.selfCheck.coverage >= 98).length} matched at 98% or better, average coverage ${Math.round(acc.reduce((a, r) => a + r.deepscrape.selfCheck.coverage, 0) / acc.length * 10) / 10}%.` : 'No site ran the accuracy check.', '');
const low = acc.filter((r) => r.deepscrape.selfCheck.coverage < 98); if (low.length) { L.push('| Site | Coverage | Seen only on the slow re-read |', '| --- | --- | --- |'); for (const r of low) L.push(`| ${r.url} | ${r.deepscrape.selfCheck.coverage}% | ${(r.deepscrape.selfCheck.differing[0] || {}).missing ? r.deepscrape.selfCheck.differing[0].missing.slice(0, 2).join(' / ').replace(/\|/g, '/').slice(0, 200) : ''} |`); L.push(''); }
L.push('## Score calibration', '', 'Rank correlation (Spearman) between DeepScrape\'s score and an established checker across the same sites: +1 means they put the sites in the same order. The checkers measure the start page; DeepScrape scores the pages it read, so some difference is expected.', '', '| DeepScrape area | Compared with | Sites | Correlation | Reading | Average gap (points) |', '| --- | --- | --- | --- | --- | --- |');
for (const k of calib) L.push(`| ${k.label} | ${k.other} | ${k.n} | ${k.rho ?? '-'} | ${verdict(k.rho)} | ${k.mad ?? '-'} |`);
L.push('');
for (const k of calib.filter((x) => x.apart.length)) { L.push(`**${k.label} vs ${k.other}, biggest disagreements:** ${k.apart.map((a) => `${a.url.replace(/^https?:\/\//, '')} (DeepScrape ${a.ds}, ${k.other} ${a.ref})`).join('; ')}`, ''); }
L.push('## Every site', '', '| Site | Pages | Time (s) | Overall | Security | Obs. | Access. | LH a11y | axe | Speed | LH perf | Search | LH SEO | Privacy | Flags |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of R) { const s = r.deepscrape.scores || {}; const v = (x) => (x == null ? '-' : x); L.push(`| ${r.url.replace(/^https?:\/\//, '')} | ${r.deepscrape.okPages} | ${r.deepscrape.seconds} | ${v(s.overall)} | ${v(s.security)} | ${r.observatory && r.observatory.grade ? `${r.observatory.grade} ${r.observatory.score}` : '-'} | ${v(s.accessibility)} | ${v(r.lighthouse && r.lighthouse.accessibility)} | ${v(r.axe && r.axe.score)} | ${v(s.speed)} | ${v(r.lighthouse && r.lighthouse.performance)} | ${v(s.search)} | ${v(r.lighthouse && r.lighthouse.seo)} | ${v(s.privacy)} | ${r.deepscrape.flags.join('; ') || 'ok'} |`); }
L.push('');
fs.writeFileSync(outMd, L.join('\n'));
fs.writeFileSync(path.join(path.dirname(outMd), 'report.json'), JSON.stringify({ meta, calibration: calib, results: R }, null, 2));
console.log(L.join('\n'));
