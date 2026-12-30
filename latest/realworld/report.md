# DeepScrape real-world test run

40 real websites, up to 15 pages each, linux v22.24.0, finished 2026-12-30T17:14:37.981Z.

## Robustness

| Result | Sites |
| --- | --- |
| Read cleanly, nothing flagged | 37 |
| Hung (over the time limit) | 1 |
| Crashed | 0 |
| Read no pages | 2 (of which expected, bot-protected: 0) |
| Other flags | 0 |

### Flagged

| Site | What it tests | Flags | Pages | Statuses | Last log lines |
| --- | --- | --- | --- | --- | --- |
| https://docs.python.org/3/ | large documentation site | hang; no scores | 14/14 | 200:14 | still running after 7 minutes / [  13] 200  https://docs.python.org/3/builtins/index.html  (509 queued) / [  14] 200  https://docs.python.org/3/library/index.html  (548 queued) |
| https://www.sanparks.org/ | South African organisation | no pages read | 0/0 |  | Done in 5s: 0 pages, 3 assets, 0 files, 0 API responses. / 1 pages need a sign-in or human check and were not scraped (listed in site.json). |
| https://httpstat.us/ | status-code test service | no pages read | 0/1 | error:1 | [   1] ERR   https://httpstat.us/  - page.goto: net::ERR_SSL_UNRECOGNIZED_NAME_ALERT at https://httpstat.us/  (0 queued) / Done in 7s: 1 pages, 0 assets, 0 files, 0 API responses. |

## Accuracy check

On 37 sites a sample of pages was re-read slowly: 36 matched at 98% or better, average coverage 99.9%.

| Site | Coverage | Seen only on the slow re-read |
| --- | --- | --- |
| https://www.lemonde.fr/ | 96.2% | MAGNUM PHOTOS / SQUARE PRINTS SALE |

## Score calibration

Rank correlation (Spearman) between DeepScrape's score and an established checker across the same sites: +1 means they put the sites in the same order. The checkers measure the start page; DeepScrape scores the pages it read, so some difference is expected.

| DeepScrape area | Compared with | Sites | Correlation | Reading | Average gap (points) |
| --- | --- | --- | --- | --- | --- |
| Security | Mozilla Observatory | 37 | 0.7 | strong agreement | 22 |
| Accessibility | Lighthouse accessibility | 36 | 0.53 | moderate agreement | 10 |
| Accessibility | axe-core | 33 | 0.53 | moderate agreement | 13 |
| Speed | Lighthouse performance | 35 | 0.63 | moderate agreement | 10 |
| Search | Lighthouse SEO | 36 | 0.49 | moderate agreement | 8 |

**Security vs Mozilla Observatory, biggest disagreements:** www.allbirds.com/ (DeepScrape 78, Mozilla Observatory 0); tailwindcss.com/ (DeepScrape 41, Mozilla Observatory 50); confessionsza.com/ (DeepScrape 86, Mozilla Observatory 45); example.com/ (DeepScrape 62, Mozilla Observatory 10)

**Accessibility vs Lighthouse accessibility, biggest disagreements:** danluu.com/ (DeepScrape 88, Lighthouse accessibility 70); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 63, Lighthouse accessibility 93); www.rust-lang.org/ (DeepScrape 98, Lighthouse accessibility 87); tailwindcss.com/ (DeepScrape 95, Lighthouse accessibility 85)

**Accessibility vs axe-core, biggest disagreements:** tailwindcss.com/ (DeepScrape 95, axe-core 40); jgthms.com/web-design-in-4-minutes/ (DeepScrape 68, axe-core 93); svelte.dev/ (DeepScrape 83, axe-core 98); ja.wikipedia.org/wiki/ (DeepScrape 61, axe-core 80)

**Speed vs Lighthouse performance, biggest disagreements:** www.w3.org/WAI/demos/bad/after/home.html (DeepScrape 100, Lighthouse performance 67); www.lemonde.fr/ (DeepScrape 100, Lighthouse performance 69); svelte.dev/ (DeepScrape 86, Lighthouse performance 97); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 100, Lighthouse performance 74)

**Search vs Lighthouse SEO, biggest disagreements:** www.cloudflare.com/ (DeepScrape 99, Lighthouse SEO 85); www.lemonde.fr/ (DeepScrape 71, Lighthouse SEO 92); www.gov.za/ (DeepScrape 98, Lighthouse SEO 85); tailwindcss.com/ (DeepScrape 100, Lighthouse SEO 91)

## Every site

| Site | Pages | Time (s) | Overall | Security | Obs. | Access. | LH a11y | axe | Speed | LH perf | Search | LH SEO | Privacy | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| example.com/ | 1 | 4 | 84 | 62 | F 10 | 95 | 100 | 92 | 100 | 100 | 80 | 80 | 85 | ok |
| paulgraham.com/ | 15 | 22 | 74 | 44 | D 30 | 67 | 76 | 46 | 100 | 94 | 75 | 75 | 85 | ok |
| quotes.toscrape.com/scroll | 15 | 24 | 79 | 47 | F 20 | 78 | 77 | 77 | 100 | 93 | 89 | 90 | 83 | ok |
| www.w3.org/WAI/demos/bad/before/home.html | 15 | 34 | 77 | 92 | B+ 80 | 63 | 93 | 37 | 100 | 74 | 90 | 45 | 38 | ok |
| www.mozilla.org/en-US/ | 15 | 57 | 92 | 75 | B+ 80 | 99 | 100 | 95 | 97 | 83 | 95 | 100 | 92 | ok |
| www.rust-lang.org/ | 15 | 28 | 86 | 62 | D- 25 | 98 | 87 | 95 | 100 | 97 | 100 | 100 | 69 | ok |
| nextjs.org/ | 15 | 111 | 90 | 92 | B 75 | 96 | 100 | 95 | 69 | 71 | 97 | 100 | 94 | ok |
| www.gov.uk/ | 15 | 117 | 98 | 100 | A+ 120 | 100 | 100 | - | 94 | 99 | 96 | 100 | 100 | ok |
| www.lemonde.fr/ | 15 | 67 | 81 | 58 | F 20 | 92 | 96 | 76 | 100 | 69 | 71 | 92 | 84 | ok |
| www.cloudflare.com/ | 15 | 101 | 70 | 74 | B 75 | 87 | 96 | 89 | 73 | 64 | 99 | 85 | 15 | ok |
| info.cern.ch/ | 14 | 22 | 81 | 47 | F 10 | 85 | - | 90 | 100 | - | 88 | - | 85 | ok |
| danluu.com/ | 5 | 36 | 73 | 58 | D- 25 | 88 | 70 | 79 | 100 | 96 | 66 | 73 | 54 | ok |
| books.toscrape.com/ | 15 | 22 | 83 | 54 | F 0 | 78 | 87 | 75 | 100 | 100 | 99 | 91 | 85 | ok |
| www.w3.org/WAI/demos/bad/after/home.html | 15 | 35 | 81 | 92 | B+ 80 | 86 | 93 | 94 | 100 | 67 | 89 | 45 | 38 | ok |
| docs.python.org/3/ | 14 | 435 | - | - | C 50 | - | 96 | 87 | - | 99 | - | 100 | - | hang; no scores |
| react.dev/ | 15 | 86 | 70 | 64 | C- 45 | 86 | 94 | 85 | 73 | 79 | 96 | 92 | 31 | ok |
| tailwindcss.com/ | 15 | 115 | 69 | 41 | C 50 | 95 | 85 | 40 | 66 | 69 | 100 | 91 | 44 | ok |
| www.gov.za/ | 15 | 61 | 77 | 78 | B+ 80 | 82 | 75 | 32 | 99 | 71 | 98 | 85 | 30 | ok |
| wordpress.org/news/ | 14 | 61 | 74 | 58 | C 55 | 83 | 100 | 94 | 92 | 94 | 84 | 92 | 54 | ok |
| muneermiller.github.io/ | 12 | 38 | 91 | 65 | C 50 | 99 | 100 | 95 | 98 | 79 | 91 | 100 | 100 | ok |
| www.berkshirehathaway.com/ | 15 | 21 | 74 | 73 | C 55 | 71 | 85 | 83 | 100 | 86 | 74 | 91 | 50 | ok |
| quotes.toscrape.com/ | 15 | 20 | 80 | 49 | F 20 | 78 | 83 | 75 | 100 | 96 | 89 | 90 | 83 | ok |
| www.scrapethissite.com/ | 15 | 22 | 66 | 46 | F 0 | 86 | 81 | 77 | 94 | 81 | 95 | 92 | 7 | ok |
| badssl.com/ | 3 | 16 | 80 | 53 | D 30 | 84 | 75 | 75 | 100 | 100 | 80 | 83 | 85 | ok |
| nodejs.org/en | 14 | 72 | 86 | 76 | C 50 | 100 | 99 | 91 | 80 | 89 | 95 | 100 | 77 | ok |
| vuejs.org/ | 15 | 50 | 83 | 84 | B 70 | 75 | 91 | 76 | 91 | 93 | 100 | 91 | 63 | ok |
| stripe.com/ | 15 | 86 | 74 | 78 | A+ 115 | 78 | 97 | - | 73 | - | 98 | 92 | 45 | ok |
| www.sanparks.org/ | 0 | 7 | - | - | D+ 40 | - | 93 | - | - | 69 | - | 40 | - | no pages read |
| www.allbirds.com/ | 15 | 273 | 71 | 78 | F 0 | 96 | 100 | 84 | 41 | 35 | 95 | 100 | 45 | ok |
| confessionsza.com/ | 15 | 144 | 71 | 86 | C- 45 | 99 | 100 | 98 | 70 | 50 | 100 | 100 | 0 | ok |
| jgthms.com/web-design-in-4-minutes/ | 15 | 31 | 64 | 43 | D- 25 | 68 | 89 | 93 | 100 | 99 | 92 | 91 | 15 | ok |
| quotes.toscrape.com/js/ | 15 | 21 | 79 | 47 | F 20 | 78 | 83 | 76 | 100 | 98 | 89 | 90 | 83 | ok |
| webscraper.io/test-sites/e-commerce/allinone | 15 | 136 | 78 | 78 | A+ 120 | 99 | 96 | 84 | 89 | 59 | 100 | 100 | 24 | ok |
| securityheaders.com/ | 6 | 18 | 80 | 84 | A+ 115 | 75 | 86 | - | 100 | 95 | 90 | 100 | 52 | ok |
| go.dev/ | 15 | 79 | 76 | 76 | A+ 105 | 60 | 88 | - | 89 | 84 | 90 | 85 | 67 | ok |
| svelte.dev/ | 14 | 68 | 82 | 68 | C 50 | 83 | 100 | 98 | 86 | 97 | 87 | 92 | 85 | ok |
| linear.app/ | 15 | 286 | 80 | 88 | B+ 80 | 87 | 93 | 98 | 67 | 48 | 99 | 100 | 61 | ok |
| ja.wikipedia.org/wiki/ | 15 | 89 | 79 | 55 | C 55 | 61 | 88 | 80 | 87 | 89 | 90 | 85 | 100 | ok |
| www.nike.com/ | 15 | 299 | 59 | 60 | C- 45 | 79 | 79 | 25 | 47 | 25 | 94 | 85 | 15 | ok |
| httpstat.us/ | 0 | 8 | - | - | - | - | - | - | - | - | - | - | - | no pages read |
