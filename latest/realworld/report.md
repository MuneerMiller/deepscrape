# DeepScrape real-world test run

30 real websites, up to 15 pages each, linux v22.24.0, finished 2026-12-30T20:57:19.797Z.

## Robustness

| Result | Sites |
| --- | --- |
| Read cleanly, nothing flagged | 29 |
| Hung (over the time limit) | 0 |
| Crashed | 0 |
| Read no pages | 0 (of which expected, bot-protected: 0) |
| Other flags | 1 |

### Flagged

| Site | What it tests | Flags | Pages | Statuses | Last log lines |
| --- | --- | --- | --- | --- | --- |
| https://www.sanparks.org/ | South African organisation | accuracy check 8.9%; only 1 page(s) | 1/1 | 200:1 | Done in 92s: 1 pages, 125 assets, 0 files, 10 API responses. / 30 pages need a sign-in or human check and were not scraped (listed in site.json). |

## Accuracy check

On 30 sites a sample of pages was re-read slowly: 29 matched at 98% or better, average coverage 96.9%.

| Site | Coverage | Seen only on the slow re-read |
| --- | --- | --- |
| https://www.sanparks.org/ | 8.9% | Performing security verification / This website uses a security service to protect against malicious bots. This page is displayed while the website verifies you are not a bot. |

## Score calibration

Rank correlation (Spearman) between DeepScrape's score and an established checker across the same sites: +1 means they put the sites in the same order. The checkers measure the start page; DeepScrape scores the pages it read, so some difference is expected.

| DeepScrape area | Compared with | Sites | Correlation | Reading | Average gap (points) |
| --- | --- | --- | --- | --- | --- |
| Security | Mozilla Observatory | 30 | 0.79 | strong agreement | 23 |
| Accessibility | Lighthouse accessibility | 29 | 0.47 | moderate agreement | 10 |
| Accessibility | axe-core | 25 | 0.5 | moderate agreement | 10 |
| Speed | Lighthouse performance | 29 | 0.51 | moderate agreement | 10 |
| Search | Lighthouse SEO | 29 | 0.6 | moderate agreement | 9 |

**Security vs Mozilla Observatory, biggest disagreements:** tailwindcss.com/ (DeepScrape 41, Mozilla Observatory 50); example.com/ (DeepScrape 62, Mozilla Observatory 10); paulgraham.com/ (DeepScrape 44, Mozilla Observatory 30); books.toscrape.com/ (DeepScrape 54, Mozilla Observatory 0)

**Accessibility vs Lighthouse accessibility, biggest disagreements:** danluu.com/ (DeepScrape 88, Lighthouse accessibility 70); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 63, Lighthouse accessibility 93); svelte.dev/ (DeepScrape 83, Lighthouse accessibility 100); tailwindcss.com/ (DeepScrape 95, Lighthouse accessibility 85)

**Accessibility vs axe-core, biggest disagreements:** tailwindcss.com/ (DeepScrape 95, axe-core 40); jgthms.com/web-design-in-4-minutes/ (DeepScrape 68, axe-core 93); svelte.dev/ (DeepScrape 83, axe-core 98); webscraper.io/test-sites/e-commerce/allinone (DeepScrape 99, axe-core 84)

**Speed vs Lighthouse performance, biggest disagreements:** www.lemonde.fr/ (DeepScrape 100, Lighthouse performance 66); www.w3.org/WAI/demos/bad/after/home.html (DeepScrape 100, Lighthouse performance 67); www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 100, Lighthouse performance 72); svelte.dev/ (DeepScrape 86, Lighthouse performance 96)

**Search vs Lighthouse SEO, biggest disagreements:** www.lemonde.fr/ (DeepScrape 71, Lighthouse SEO 92); tailwindcss.com/ (DeepScrape 100, Lighthouse SEO 91); vuejs.org/ (DeepScrape 100, Lighthouse SEO 91); securityheaders.com/ (DeepScrape 90, Lighthouse SEO 100)

## Every site

| Site | Pages | Time (s) | Overall | Security | Obs. | Access. | LH a11y | axe | Speed | LH perf | Search | LH SEO | Privacy | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| example.com/ | 1 | 6 | 84 | 62 | F 10 | 95 | 100 | 92 | 100 | 100 | 80 | 80 | 85 | ok |
| paulgraham.com/ | 15 | 23 | 74 | 44 | D 30 | 67 | 76 | 46 | 100 | 95 | 75 | 75 | 85 | ok |
| quotes.toscrape.com/scroll | 15 | 23 | 79 | 47 | F 20 | 78 | 77 | 77 | 100 | 94 | 89 | 90 | 83 | ok |
| www.w3.org/WAI/demos/bad/before/home.html | 15 | 34 | 77 | 92 | B+ 80 | 63 | 93 | 37 | 100 | 72 | 90 | 45 | 38 | ok |
| www.mozilla.org/en-US/ | 15 | 55 | 92 | 75 | B+ 80 | 99 | 100 | 95 | 97 | 80 | 95 | 100 | 92 | ok |
| www.rust-lang.org/ | 15 | 24 | 86 | 62 | D- 25 | 98 | 87 | 95 | 100 | 96 | 100 | 100 | 69 | ok |
| nextjs.org/ | 15 | 88 | 90 | 92 | B 75 | 96 | 100 | 95 | 69 | 71 | 97 | 100 | 94 | ok |
| www.gov.uk/ | 15 | 43 | 97 | 100 | A+ 120 | 99 | 100 | - | 92 | 77 | 96 | 100 | 100 | ok |
| www.lemonde.fr/ | 15 | 41 | 81 | 58 | F 20 | 92 | 96 | 76 | 100 | 66 | 71 | 92 | 84 | ok |
| info.cern.ch/ | 14 | 20 | 81 | 47 | F 10 | 85 | - | 90 | 100 | - | 88 | - | 85 | ok |
| danluu.com/ | 5 | 32 | 73 | 58 | D- 25 | 88 | 70 | 79 | 100 | 100 | 66 | 73 | 54 | ok |
| books.toscrape.com/ | 15 | 22 | 83 | 54 | F 0 | 78 | 87 | 75 | 100 | 99 | 99 | 91 | 85 | ok |
| www.w3.org/WAI/demos/bad/after/home.html | 15 | 33 | 81 | 92 | B+ 80 | 86 | 93 | 94 | 100 | 67 | 89 | 45 | 38 | ok |
| docs.python.org/3/ | 15 | 37 | 89 | 68 | C 50 | 94 | 96 | 87 | 100 | 100 | 97 | 100 | 85 | ok |
| react.dev/ | 15 | 71 | 70 | 64 | C- 45 | 85 | 94 | 85 | 71 | 85 | 99 | 92 | 33 | ok |
| tailwindcss.com/ | 15 | 108 | 69 | 41 | C 50 | 95 | 85 | 40 | 66 | 72 | 100 | 91 | 44 | ok |
| www.berkshirehathaway.com/ | 15 | 21 | 74 | 73 | C 55 | 71 | 85 | 83 | 100 | 99 | 74 | 91 | 50 | ok |
| quotes.toscrape.com/ | 15 | 21 | 80 | 49 | F 20 | 78 | 83 | 75 | 100 | 96 | 89 | 90 | 83 | ok |
| www.scrapethissite.com/ | 15 | 22 | 66 | 46 | F 0 | 86 | 81 | 77 | 95 | 83 | 95 | 92 | 6 | ok |
| badssl.com/ | 3 | 13 | 80 | 53 | D 30 | 84 | 75 | 75 | 100 | 100 | 80 | 83 | 85 | ok |
| nodejs.org/en | 14 | 73 | 86 | 76 | C 50 | 100 | 99 | 91 | 80 | 88 | 95 | 100 | 77 | ok |
| vuejs.org/ | 15 | 49 | 81 | 84 | B 70 | 75 | 91 | 76 | 82 | 95 | 100 | 91 | 63 | ok |
| stripe.com/ | 15 | 88 | 74 | 78 | A+ 115 | 78 | 97 | - | 73 | 41 | 98 | 92 | 45 | ok |
| www.sanparks.org/ | 1 | 92 | 66 | 50 | D+ 40 | 100 | 93 | - | 68 | 76 | 90 | 40 | 21 | accuracy check 8.9%; only 1 page(s) |
| jgthms.com/web-design-in-4-minutes/ | 15 | 33 | 64 | 44 | D- 25 | 68 | 89 | 93 | 100 | 88 | 92 | 91 | 18 | ok |
| quotes.toscrape.com/js/ | 15 | 21 | 79 | 47 | F 20 | 78 | 83 | 76 | 100 | 92 | 89 | 90 | 83 | ok |
| webscraper.io/test-sites/e-commerce/allinone | 15 | 133 | 81 | 88 | A+ 120 | 99 | 96 | 84 | 89 | 74 | 100 | 100 | 29 | ok |
| securityheaders.com/ | 6 | 17 | 80 | 84 | A+ 115 | 75 | 86 | - | 100 | 95 | 90 | 100 | 52 | ok |
| go.dev/ | 15 | 54 | 76 | 76 | A+ 105 | 60 | 88 | - | 89 | 78 | 90 | 85 | 67 | ok |
| svelte.dev/ | 14 | 60 | 83 | 68 | C 50 | 83 | 100 | 98 | 86 | 96 | 92 | 92 | 85 | ok |
