'use strict';
// Small fixture websites for testing DeepScrape Live end to end. Each has known content and known problems, so a test
// can check every finding, score and export against what is really there.
//   good    - does everything right: all protective headers, alt text, labels, one h1, descriptions, no trackers
//   bad     - does most things wrong: no headers, missing alt/labels/lang, zoom blocked, mixed content, a password form
//             over http, cookies without flags, trackers with no cookie notice, broken links, duplicate titles,
//             thin pages, a robots.txt rule and a page it forbids
//   design  - a stylesheet with known colours, fonts, sizes, radii, variables and breakpoints
//   big     - 80 linked pages, to test the page limit
//   slow    - answers each page after 2.5 seconds
const http = require('http');

const GOOD_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'content-security-policy': "default-src 'self'; frame-ancestors 'self'",
  'x-frame-options': 'SAMEORIGIN', 'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin', 'permissions-policy': 'camera=(), microphone=()',
};
const page = (title, body, { lang = 'en', desc = `About ${title}.`, head = '' } = {}) => `<!doctype html><html${lang ? ` lang="${lang}"` : ''}><head><meta charset="utf-8"><title>${title}</title>${desc ? `<meta name="description" content="${desc}">` : ''}<meta name="viewport" content="width=device-width, initial-scale=1"><meta property="og:title" content="${title}">${head}</head><body>${body}</body></html>`;
const words = (n, seed = 1) => Array.from({ length: n }, (_, i) => ['garden', 'school', 'music', 'craft', 'teacher', 'library', 'festival', 'woodwork'][(i * 3 + seed) % 8]).join(' ');

const SITES = {
  good(req) {
    const nav = '<nav><a href="/">Home</a> <a href="/about">About</a> <a href="/contact">Contact</a> <a href="/privacy">Privacy policy</a></nav>';
    const pages = {
      '/': page('Good site home', `${nav}<main><h1>Welcome</h1><p>${words(220)}</p><img src="/logo.png" alt="Good site logo"><h2>News</h2><p>${words(60, 2)}</p></main>`),
      '/about': page('About the good site', `${nav}<main><h1>About us</h1><p>${words(200, 3)}</p></main>`),
      '/contact': page('Contact the good site', `${nav}<main><h1>Contact</h1><p>${words(160, 4)}</p><p>Email <a href="mailto:hello@good.example">hello@good.example</a> or call <a href="tel:+27215550100">021 555 0100</a>.</p><form action="/send" method="post"><label for="n">Name</label><input id="n" name="n"><button>Send</button></form></main>`),
      '/privacy': page('Privacy policy', `${nav}<main><h1>Privacy policy</h1><p>${words(300, 5)}</p></main>`),
    };
    if (req.url === '/logo.png') return [200, { 'content-type': 'image/png', ...GOOD_HEADERS }, 'PNG'];
    if (req.url === '/robots.txt') return [200, { 'content-type': 'text/plain' }, 'User-agent: *\nAllow: /\n'];
    return pages[req.url] ? [200, { 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'identity', ...GOOD_HEADERS }, pages[req.url]] : [404, { 'content-type': 'text/html', ...GOOD_HEADERS }, page('Not found', '<main><h1>Not found</h1></main>')];
  },
  bad(req) {
    const nav = '<a href="/">Home</a> <a href="/shop">Shop</a> <a href="/login">Log in</a> <a href="/gone">Old page</a> <a href="/private/secret">Members</a> <a href="https://example.org/" target="_blank">Partner</a> <a href="/shop"><img src="/i/cart.png"></a>';
    const tracker = '<script src="https://www.googletagmanager.com/gtag/js?id=G-TEST"></script><script src="https://connect.facebook.net/en_US/fbevents.js"></script><script src="https://cdn.other.example/lib.js"></script>';
    const pages = {
      '/': page('Bad site', `${nav}<h1>Home</h1><h1>Second main heading</h1><h4>Skipped levels</h4><p>${words(40)}</p><img src="/i/a.png"><img src="/i/b.png"><img src="http://insecure.example/c.png"><button></button>${tracker}`, { lang: '', desc: '', head: '<meta name="viewport" content="width=device-width, user-scalable=no">' }),
      '/shop': page('Bad site', `${nav}<h1>Shop</h1><p>${words(30, 2)}</p><input type="text" name="q"><img src="/i/d.png">${tracker}`, { lang: '', desc: '' }),
      '/login': page('Bad site', `${nav}<h1>Log in</h1><form action="http://bad.example/login" method="post"><input name="u"><input type="password" name="p"><button>Go</button></form>`, { lang: '' }),
      '/private/secret': page('Members only', '<h1>Secret</h1><p>Should never be read: robots.txt forbids it.</p>'),
    };
    const H = { 'content-type': 'text/html; charset=utf-8', server: 'Apache/2.4.1 (Unix)', 'x-powered-by': 'PHP/7.2.0', 'set-cookie': ['session=abc; Path=/', 'pref=1; Path=/; Secure'] };
    if (req.url === '/robots.txt') return [200, { 'content-type': 'text/plain' }, 'User-agent: *\nDisallow: /private/\n'];
    if (req.url.startsWith('/i/')) return [200, { 'content-type': 'image/png' }, 'PNG'];
    return pages[req.url] ? [200, H, pages[req.url]] : [404, H, page('Bad site', '<h1>Missing</h1>', { lang: '' })];
  },
  design(req) {
    const css = `:root{--brand:#0b7a75;--ink:#10223a;--radius:12px}
body{font-family:"Outfit",Arial,sans-serif;color:#10223a;background:#f4f8f9;font-size:16px}
h1{font-size:48px;color:#0b7a75}h2{font-size:32px}small{font-size:13px}
.card{background:#ffffff;border:1px solid #d6e1e7;border-radius:12px;box-shadow:0 2px 6px rgba(0,0,0,.08)}
.btn{background:#ff7a1a;color:#ffffff;border-radius:999px;font-family:Inter,sans-serif}
@media (max-width:820px){h1{font-size:32px}}@media (min-width:1240px){body{font-size:17px}}`;
    if (req.url === '/style.css') return [200, { 'content-type': 'text/css', ...GOOD_HEADERS }, css];
    if (req.url === '/robots.txt') return [404, { 'content-type': 'text/plain' }, 'none'];
    if (req.url === '/') return [200, { 'content-type': 'text/html', ...GOOD_HEADERS }, page('Design site', `<main><h1>Design</h1><div class="card" style="color:#334455">${words(200)}</div><a class="btn" href="/">Go</a></main><p><a href="/privacy">Privacy</a></p>`, { head: '<link rel="stylesheet" href="/style.css"><style>.extra{color:#aa00ff}</style>' })];
    return [404, { 'content-type': 'text/html' }, page('Not found', '<main><h1>Nope</h1></main>')];
  },
  big(req) {
    const m = req.url.match(/^\/p\/(\d+)$/); const i = m ? Number(m[1]) : 0;
    if (req.url === '/robots.txt') return [200, { 'content-type': 'text/plain' }, 'User-agent: *\nAllow: /\n'];
    if (req.url !== '/' && !m) return [404, { 'content-type': 'text/html' }, 'no'];
    const links = Array.from({ length: 80 }, (_, k) => `<a href="/p/${k}">Page ${k}</a>`).join(' ');
    return [200, { 'content-type': 'text/html', ...GOOD_HEADERS }, page(`Big site page ${i}`, `<main><h1>Page ${i}</h1><p>${words(180, i)}</p>${links}</main>`)];
  },
  slow(req) {
    if (req.url === '/robots.txt') return [200, { 'content-type': 'text/plain' }, 'User-agent: *\nAllow: /\n'];
    return [200, { 'content-type': 'text/html', ...GOOD_HEADERS }, page('Slow site', `<main><h1>Slow</h1><p>${words(200)}</p></main>`), 2500];
  },
};

function startSite(name) {
  const server = http.createServer((req, res) => {
    const [status, headers, body, delay = 0] = SITES[name](req);
    setTimeout(() => { res.writeHead(status, headers); res.end(body); }, delay);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ name, server, url: `http://127.0.0.1:${server.address().port}/` })));
}
module.exports = { startSite, SITES: Object.keys(SITES) };
if (require.main === module) (async () => { for (const n of Object.keys(SITES)) { const s = await startSite(n); console.log(n.padEnd(7), s.url); } console.log('\nFixture sites running. Ctrl+C to stop.'); })();
