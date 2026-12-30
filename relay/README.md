# DeepScrape Live relay

Browsers are not allowed to read other websites from a page, so DeepScrape Live sends each address through this small
relay. It fetches the page and hands it back with its status code and response headers (which the security checks need).

It only does what a visitor's browser would do, and less:

- GET requests only, to public `http` and `https` addresses on the normal ports
- never private networks, this computer, or cloud metadata addresses (checked again after redirects)
- web pages, stylesheets and text only, at most 3 MB each, 15 seconds each
- cookie values are never passed on, only whether each cookie is Secure and HttpOnly
- only the DeepScrape Live page (and local testing) may use it

## Deploy (Cloudflare Workers, free plan)

1. Sign in at <https://dash.cloudflare.com> (any free account).
2. Workers & Pages, Create, Create Worker, name it `deepscrape-relay`, Deploy.
3. Edit code, replace everything with the contents of `relay/worker.mjs`, Deploy.
4. Its address looks like `https://deepscrape-relay.<your-subdomain>.workers.dev`. Put that in `DEFAULT_RELAY` near the
   top of the script in `docs/index.html`.

Or from a terminal with Node: `npx wrangler deploy relay/worker.mjs --name deepscrape-relay --compatibility-date 2026-11-01`.

The free plan allows 100,000 requests a day; one scrape of 25 pages uses about 30.

## Test it locally

`npm run live` starts the relay and the page on this computer. Open the address it prints. `npm run test:live` runs the
whole end-to-end test against the fixture websites in `test/live/sites.js`.
