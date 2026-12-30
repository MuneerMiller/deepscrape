# DeepScrape real-world test run

40 real websites, up to 15 pages each, linux v22.24.0, finished 2026-12-30T16:35:01.063Z.

## Robustness

| Result | Sites |
| --- | --- |
| Read cleanly, nothing flagged | 34 |
| Hung (over the time limit) | 2 |
| Crashed | 0 |
| Read no pages | 2 (of which expected, bot-protected: 0) |
| Other flags | 2 |

### Flagged

| Site | What it tests | Flags | Pages | Statuses | Last log lines |
| --- | --- | --- | --- | --- | --- |
| https://muneermiller.github.io/ | owner's portfolio, GitHub Pages | 11 of 15 pages without text | 15/15 | 200:15 | Done in 27s: 15 pages, 44 assets, 11 files, 18 API responses. / 9 URLs were still queued (page limit reached or stopped). Resume to continue. |
| https://www.sanparks.org/ | South African organisation | no pages read | 0/0 |  | Done in 5s: 0 pages, 3 assets, 0 files, 0 API responses. / 1 pages need a sign-in or human check and were not scraped (listed in site.json). |
| https://svelte.dev/ | Svelte site | 9 of 14 pages without text | 14/15 | 200:14 404:1 | Done in 43s: 15 pages, 99 assets, 13 files, 6 API responses. / 437 URLs were still queued (page limit reached or stopped). Resume to continue. |
| https://linear.app/ | animated single-page app | hang | 15/15 | 200:15 | still running after 7 minutes / Done in 432s: 15 pages, 836 assets, 2 files, 658 API responses. / 1306 URLs were still queued (page limit reached or stopped). Resume to continue. |
| https://www.nike.com/ | bot-protected shop | hang | 15/15 | 200:15 | still running after 7 minutes / Done in 423s: 15 pages, 369 assets, 0 files, 1075 API responses. / 22993 URLs were still queued (page limit reached or stopped). Resume to continue. |
| https://httpstat.us/ | status-code test service | no pages read | 0/1 | error:1 | [   1] ERR   https://httpstat.us/  - page.goto: net::ERR_SSL_UNRECOGNIZED_NAME_ALERT at https://httpstat.us/  (0 queued) / Done in 7s: 1 pages, 0 assets, 0 files, 0 API responses. |

## Accuracy check

On 38 sites a sample of pages was re-read slowly: 38 matched at 98% or better, average coverage 99.9%.

## Score calibration

Rank correlation (Spearman) between DeepScrape's score and an established checker across the same sites: +1 means they put the sites in the same order. The checkers measure the start page; DeepScrape scores the pages it read, so some difference is expected.

| DeepScrape area | Compared with | Sites | Correlation | Reading | Average gap (points) |
| --- | --- | --- | --- | --- | --- |
| Security | Mozilla Observatory | 39 | 0.66 | moderate agreement | 23 |
| Accessibility | Lighthouse accessibility | 37 | 0.44 | moderate agreement | 13 |
| Accessibility | axe-core | 34 | 0.52 | moderate agreement | 13 |
| Speed | Lighthouse performance | 38 | 0.55 | moderate agreement | 11 |
| Search | Lighthouse SEO | 37 | 0.46 | moderate agreement | 8 |

**Security vs Mozilla Observatory, biggest disagreements:** www.allbirds.com/ (DeepScrape 78, Mozilla Observatory 0); www.sanparks.org/ (DeepScrape 100, Mozilla Observatory 40); tailwindcss.com/ (DeepScrape 41, Mozilla Observatory 50); confessionsza.com/ (DeepScrape 86, Mozilla Observatory 45)

**Accessibility vs Lighthouse accessibility, biggest disagreements:** danluu.com/ (DeepScrape 88, Lighthouse accessibility 70); www.cloudflare.com/ (DeepScrape 55, Lighthouse accessibility 96); www.allbirds.com/ (DeepScrape 72, Lighthouse accessibility 100); www.rust-lang.org/ (DeepScrape 97, Lighthouse accessibility 87)

**Accessibility vs axe-core, biggest disagreements:** jgthms.com/web-design-in-4-minutes/ (DeepScrape 65, axe-core 93); www.cloudflare.com/ (DeepScrape 55, axe-core 89); linear.app/ (DeepScrape 78, axe-core 98); www.lemonde.fr/ (DeepScrape 92, axe-core 76)

**Speed vs Lighthouse performance, biggest disagreements:** www.w3.org/WAI/demos/bad/before/home.html (DeepScrape 100, Lighthouse performance 67); www.w3.org/WAI/demos/bad/after/home.html (DeepScrape 100, Lighthouse performance 67); www.lemonde.fr/ (DeepScrape 100, Lighthouse performance 69); nodejs.org/en (DeepScrape 80, Lighthouse performance 94)

**Search vs Lighthouse SEO, biggest disagreements:** www.gov.za/ (DeepScrape 98, Lighthouse SEO 77); www.lemonde.fr/ (DeepScrape 71, Lighthouse SEO 92); www.cloudflare.com/ (DeepScrape 99, Lighthouse SEO 85); tailwindcss.com/ (DeepScrape 100, Lighthouse SEO 91)

## Every site

| Site | Pages | Time (s) | Overall | Security | Obs. | Access. | LH a11y | axe | Speed | LH perf | Search | LH SEO | Privacy | Flags |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| example.com/ | 1 | 5 | 84 | 62 | F 10 | 95 | 100 | 92 | 100 | 99 | 80 | 80 | 85 | ok |
| paulgraham.com/ | 15 | 22 | 74 | 44 | D 30 | 67 | 76 | 46 | 100 | 91 | 75 | 75 | 85 | ok |
| quotes.toscrape.com/scroll | 15 | 26 | 79 | 47 | F 20 | 78 | 77 | 77 | 100 | 88 | 89 | 90 | 83 | ok |
| www.w3.org/WAI/demos/bad/before/home.html | 15 | 36 | 77 | 92 | B+ 80 | 63 | 93 | 37 | 100 | 67 | 90 | 45 | 38 | ok |
| www.mozilla.org/en-US/ | 15 | 76 | 91 | 75 | B+ 80 | 96 | 100 | 95 | 97 | 80 | 95 | 100 | 92 | ok |
| www.rust-lang.org/ | 15 | 26 | 86 | 62 | D- 25 | 97 | 87 | 95 | 100 | 99 | 100 | 100 | 69 | ok |
| nextjs.org/ | 15 | 116 | 87 | 92 | B 75 | 85 | 100 | 95 | 69 | 69 | 97 | 100 | 94 | ok |
| www.gov.uk/ | 15 | 45 | 97 | 100 | A+ 120 | 98 | 100 | - | 92 | 99 | 96 | 100 | 100 | ok |
| www.lemonde.fr/ | 15 | 53 | 81 | 58 | F 20 | 92 | 96 | 76 | 100 | 69 | 71 | 92 | 84 | ok |
| www.cloudflare.com/ | 15 | 133 | 63 | 74 | B 75 | 55 | 96 | 89 | 73 | 62 | 99 | 85 | 15 | ok |
| info.cern.ch/ | 14 | 24 | 81 | 47 | F 10 | 85 | - | 90 | 100 | - | 88 | - | 85 | ok |
| danluu.com/ | 5 | 33 | 77 | 59 | D- 25 | 88 | 70 | 79 | 100 | 100 | 85 | 73 | 54 | ok |
| books.toscrape.com/ | 15 | 23 | 83 | 54 | F 0 | 78 | 87 | 75 | 100 | 100 | 99 | 91 | 85 | ok |
| www.w3.org/WAI/demos/bad/after/home.html | 15 | 35 | 81 | 92 | B+ 80 | 86 | 93 | 94 | 100 | 67 | 89 | 45 | 38 | ok |
| docs.python.org/3/ | 15 | 391 | 89 | 68 | C 50 | 94 | 96 | 87 | 100 | 100 | 97 | 100 | 85 | ok |
| react.dev/ | 15 | 73 | 70 | 64 | C- 45 | 80 | 94 | 85 | 73 | 77 | 99 | 92 | 33 | ok |
| tailwindcss.com/ | 15 | 113 | 64 | 41 | C 50 | 70 | 85 | 40 | 66 | 71 | 100 | 91 | 44 | ok |
| www.gov.za/ | 15 | 72 | 72 | 78 | B+ 80 | 57 | 75 | 32 | 99 | 83 | 98 | 77 | 28 | ok |
| wordpress.org/news/ | 14 | 52 | 74 | 58 | C 55 | 79 | 100 | 94 | 93 | 97 | 85 | 92 | 54 | ok |
| muneermiller.github.io/ | 15 | 31 | 87 | 65 | C 50 | 96 | 100 | 95 | 83 | 84 | 92 | 100 | 100 | 11 of 15 pages without text |
| www.berkshirehathaway.com/ | 15 | 24 | 74 | 73 | C 55 | 71 | 85 | 83 | 100 | 77 | 74 | 91 | 50 | ok |
| quotes.toscrape.com/ | 15 | 27 | 80 | 49 | F 20 | 78 | 83 | 75 | 100 | 91 | 89 | 90 | 83 | ok |
| www.scrapethissite.com/ | 15 | 25 | 65 | 46 | F 0 | 86 | 81 | 77 | 94 | 77 | 95 | 92 | 6 | ok |
| badssl.com/ | 3 | 18 | 80 | 53 | D 30 | 84 | 75 | 75 | 100 | 100 | 80 | 83 | 85 | ok |
| nodejs.org/en | 14 | 75 | 84 | 76 | C 50 | 90 | 99 | 91 | 80 | 94 | 95 | 100 | 77 | ok |
| vuejs.org/ | 15 | 56 | 81 | 84 | B 70 | 75 | 91 | 76 | 84 | 89 | 100 | 91 | 61 | ok |
| stripe.com/ | 15 | 103 | 75 | 78 | A+ 115 | 78 | 97 | - | 74 | 29 | 98 | 92 | 45 | ok |
| www.sanparks.org/ | 0 | 9 | 95 | 100 | D+ 40 | - | 94 | - | 100 | 75 | - | 100 | 85 | no pages read |
| www.allbirds.com/ | 15 | 391 | 66 | 78 | F 0 | 72 | 100 | 84 | 41 | 30 | 95 | 100 | 45 | ok |
| confessionsza.com/ | 15 | 181 | 69 | 86 | C- 45 | 90 | 100 | 98 | 70 | 50 | 100 | 100 | 0 | ok |
| jgthms.com/web-design-in-4-minutes/ | 15 | 28 | 63 | 43 | D- 25 | 65 | 89 | 93 | 100 | 100 | 92 | 91 | 15 | ok |
| quotes.toscrape.com/js/ | 15 | 20 | 79 | 47 | F 20 | 78 | 83 | 76 | 100 | 91 | 89 | 90 | 83 | ok |
| webscraper.io/test-sites/e-commerce/allinone | 15 | 131 | 78 | 78 | A+ 120 | 98 | 96 | 84 | 89 | 79 | 100 | 100 | 24 | ok |
| securityheaders.com/ | 7 | 16 | 80 | 84 | A+ 115 | 75 | 86 | - | 100 | 87 | 90 | 100 | 52 | ok |
| go.dev/ | 15 | 68 | 76 | 76 | A+ 105 | 60 | 88 | - | 89 | 89 | 90 | 85 | 67 | ok |
| svelte.dev/ | 14 | 46 | 83 | 67 | C 50 | 84 | 100 | 98 | 91 | 96 | 90 | 92 | 85 | 9 of 14 pages without text |
| linear.app/ | 15 | 435 | 79 | 88 | B+ 80 | 78 | 93 | 98 | 67 | 52 | 99 | 92 | 61 | hang |
| ja.wikipedia.org/wiki/ | 15 | 81 | 76 | 55 | C 55 | 50 | 88 | 80 | 86 | 89 | 90 | 85 | 100 | ok |
| www.nike.com/ | 15 | 435 | 57 | 60 | C- 45 | 67 | 79 | 25 | 47 | 25 | 94 | 85 | 15 | hang |
| httpstat.us/ | 0 | 8 | 96 | 100 | - | - | - | - | 100 | - | 100 | - | 85 | no pages read |
