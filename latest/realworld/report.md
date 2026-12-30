# DeepScrape real-world test run

30 real websites, up to 15 pages each, linux v22.24.0, finished 2026-12-30T20:45:27.419Z.

## Robustness

| Result | Sites |
| --- | --- |
| Read cleanly, nothing flagged | 29 |
| Hung (over the time limit) | 0 |
| Crashed | 0 |
| Read no pages | 1 (of which expected, bot-protected: 0) |
| Other flags | 0 |

### Flagged

| Site | What it tests | Flags | Pages | Statuses | Last log lines |
| --- | --- | --- | --- | --- | --- |
| https://www.sanparks.org/ | South African organisation | no pages read | 0/0 |  | Done in 5s: 0 pages, 3 assets, 0 files, 0 API responses. / 1 pages need a sign-in or human check and were not scraped (listed in site.json). |

## Accuracy check

On 29 sites a sample of pages was re-read slowly: 29 matched at 98% or better, average coverage 99.9%.

## Score calibration

Rank correlation (Spearman) between DeepScrape's score and an established checker across the same sites: +1 means they put the sites in the same order. The checkers measure the start page; DeepScrape scores the pages it read, so some difference is expected.

| DeepScrape area | Compared with | Sites | Correlation | Reading | Average gap (points) |
| --- | --- | --- | --- | --- | --- |
| Security | Mozilla Observatory | 29 | 0.79 | strong agreement | 24 |
| Accessibility | Lighthouse accessibility | 28 | 0.47 | moderate agreement | 10 |
| Accessibility | axe-core | 25 | 0.5 | moderate agreement | 10 |
| Speed | Lighthouse performance | 28 | 0.51 | moderate agreement | 10 |
| Search | Lighthouse SEO | 28 | 0.56 | moderate agreement | 8 |

**Security vs Mozilla Observatory, biggest disagreements:** tailwindcss.com/ (DeepScrape 41, Mozilla Observatory 50); paulgraham.com/ (DeepScrape 44, Mozilla Observatory 30); example.com/ (DeepScrape 62, Mozilla Observatory 10); books.toscrape.com/ (DeepScrape 54, Mozilla Observatory 0)

**Accessibility vs Lighthouse accessibility, biggest disagreements:** danluu.com/ (DeepScrape 88, Lighthouse accessibility 70); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 63, Lighthouse accessibility 93); tailwindcss.com/ (DeepScrape 95, Lighthouse accessibility 85); svelte.dev/ (DeepScrape 83, Lighthouse accessibility 100)

**Accessibility vs axe-core, biggest disagreements:** tailwindcss.com/ (DeepScrape 95, axe-core 40); jgthms.com/web-design-in-4-minutes/ (DeepScrape 68, axe-core 93); svelte.dev/ (DeepScrape 83, axe-core 98); webscraper.io/test-sites/e-commerce/allinone (DeepScrape 99, axe-core 84)

**Speed vs Lighthouse performance, biggest disagreements:** www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 100, Lighthouse performance 67); www.lemonde.fr/ (DeepScrape 100, Lighthouse performance 69); www.gov.uk/ (DeepScrape 91, Lighthouse performance 99); svelte.dev/ (DeepScrape 86, Lighthouse performance 97)

**Search vs Lighthouse SEO, biggest disagreements:** www.lemonde.fr/ (DeepScrape 71, Lighthouse SEO 92); tailwindcss.com/ (DeepScrape 100, Lighthouse SEO 91); vuejs.org/ (DeepScrape 100, Lighthouse SEO 91); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 90, Lighthouse SEO 45)

## Every site

| Site | Pages | Time (s) | Overall | Security | Obs. | Access. | LH a11y | axe | Speed | LH perf | Search | LH SEO | Privacy | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| example.com/ | 1 | 5 | 84 | 62 | F 10 | 95 | 100 | 92 | 100 | 94 | 80 | 80 | 85 | ok |
| paulgraham.com/ | 15 | 20 | 74 | 44 | D 30 | 67 | 76 | 46 | 100 | 95 | 75 | 75 | 85 | ok |
| quotes.toscrape.com/scroll | 15 | 24 | 79 | 47 | F 20 | 78 | 77 | 77 | 100 | 92 | 89 | 90 | 83 | ok |
| www.w3.org/WAI/demos/bad/before/home.html | 15 | 34 | 77 | 92 | B+ 80 | 63 | 93 | 37 | 100 | 67 | 90 | 45 | 38 | ok |
| www.mozilla.org/en-US/ | 15 | 57 | 92 | 75 | B+ 80 | 99 | 100 | 95 | 97 | 80 | 95 | 100 | 92 | ok |
| www.rust-lang.org/ | 15 | 27 | 86 | 62 | D- 25 | 98 | 87 | 95 | 100 | 97 | 100 | 100 | 69 | ok |
| nextjs.org/ | 15 | 102 | 90 | 92 | B 75 | 96 | 100 | 95 | 69 | 70 | 97 | 100 | 94 | ok |
| www.gov.uk/ | 15 | 45 | 97 | 100 | A+ 120 | 99 | 100 | - | 91 | 99 | 96 | 100 | 100 | ok |
| www.lemonde.fr/ | 15 | 46 | 81 | 58 | F 20 | 92 | 96 | 76 | 100 | 69 | 71 | 92 | 84 | ok |
| info.cern.ch/ | 14 | 21 | 81 | 47 | F 10 | 85 | - | 90 | 100 | - | 88 | - | 85 | ok |
| danluu.com/ | 5 | 32 | 73 | 58 | D- 25 | 88 | 70 | 79 | 100 | 100 | 66 | 73 | 54 | ok |
| books.toscrape.com/ | 15 | 23 | 83 | 54 | F 0 | 78 | 87 | 75 | 100 | 99 | 99 | 91 | 85 | ok |
| www.w3.org/WAI/demos/bad/after/home.html | 15 | 33 | 81 | 92 | B+ 80 | 86 | 93 | 94 | 100 | 76 | 89 | 45 | 38 | ok |
| docs.python.org/3/ | 15 | 37 | 89 | 68 | C 50 | 94 | 96 | 87 | 100 | 100 | 97 | 100 | 85 | ok |
| react.dev/ | 15 | 76 | 71 | 64 | C- 45 | 85 | 94 | 85 | 72 | 77 | 99 | 92 | 33 | ok |
| tailwindcss.com/ | 15 | 109 | 69 | 41 | C 50 | 95 | 85 | 40 | 66 | 72 | 100 | 91 | 44 | ok |
| www.berkshirehathaway.com/ | 15 | 21 | 74 | 73 | C 55 | 71 | 85 | 83 | 100 | 93 | 74 | 91 | 50 | ok |
| quotes.toscrape.com/ | 15 | 19 | 80 | 49 | F 20 | 78 | 83 | 75 | 100 | 91 | 89 | 90 | 83 | ok |
| www.scrapethissite.com/ | 15 | 21 | 65 | 46 | F 0 | 86 | 81 | 77 | 94 | 88 | 95 | 92 | 6 | ok |
| badssl.com/ | 3 | 10 | 80 | 53 | D 30 | 84 | 75 | 75 | 100 | 100 | 80 | 83 | 85 | ok |
| nodejs.org/en | 14 | 72 | 86 | 76 | C 50 | 100 | 99 | 91 | 80 | 88 | 95 | 100 | 77 | ok |
| vuejs.org/ | 15 | 46 | 82 | 84 | B 70 | 75 | 91 | 76 | 85 | 87 | 100 | 91 | 64 | ok |
| stripe.com/ | 15 | 85 | 75 | 78 | A+ 115 | 78 | 97 | - | 74 | 39 | 98 | 92 | 45 | ok |
| www.sanparks.org/ | 0 | 6 | - | - | D+ 40 | - | 93 | - | - | 70 | - | 40 | - | no pages read |
| jgthms.com/web-design-in-4-minutes/ | 15 | 32 | 65 | 45 | D- 25 | 68 | 89 | 93 | 100 | 98 | 92 | 91 | 18 | ok |
| quotes.toscrape.com/js/ | 15 | 25 | 79 | 47 | F 20 | 78 | 83 | 76 | 100 | 97 | 89 | 90 | 83 | ok |
| webscraper.io/test-sites/e-commerce/allinone | 15 | 134 | 78 | 78 | A+ 120 | 99 | 96 | 84 | 89 | 61 | 100 | 100 | 24 | ok |
| securityheaders.com/ | 6 | 17 | 80 | 84 | A+ 115 | 75 | 86 | - | 100 | 96 | 90 | 100 | 52 | ok |
| go.dev/ | 15 | 55 | 76 | 76 | A+ 105 | 60 | 88 | - | 89 | 84 | 90 | 85 | 67 | ok |
| svelte.dev/ | 14 | 63 | 82 | 68 | C 50 | 83 | 100 | 98 | 86 | 97 | 87 | 92 | 85 | ok |
