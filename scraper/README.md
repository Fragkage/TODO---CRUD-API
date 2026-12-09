# The polite scraper

FlyRank Internship · Backend AI Engineering · W5 · A9

## Target classification

| Question | Answer |
|----------|--------|
| **Which site?** | [Books to Scrape](https://books.toscrape.com), part of [toscrape.com](https://toscrape.com) |
| **Why this site?** | toscrape.com describes itself as a *web scraping sandbox*: a fake bookstore built so people can practise scraping. That statement on its own page is the permission to automate it. |
| **How much?** | Only the **first 3 catalogue pages** (`page-1.html` to `page-3.html`), which list **60 books**, plus each of those 60 book pages. That's 63 page requests on a clean run, and close to 0 on a rerun because pages are cached. |
| **What data?** | Public catalogue facts for each book: title, product URL, price, availability, star rating and description. No personal data, no accounts, nothing behind a login. |
| **robots.txt** | Requested `https://books.toscrape.com/robots.txt` once: **no robots file found** (the server returns a 404 page). A missing file isn't permission. The permission comes from the sandbox statement above. |
| **Why it's appropriate** | The site exists for exactly this exercise, the scope is small and fixed, and the scraper is slow and identifies itself. |

**I will not reuse this code on another site without checking its rules and terms first.**

---

## Run it (under 5 minutes)

**Lane:** JavaScript. Node.js 20+ with built-in `fetch`, [Cheerio](https://cheerio.js.org/) for HTML and [Zod](https://zod.dev/) for the schema.

```bash
git clone https://github.com/Fragkage/TODO---CRUD-API.git
cd TODO---CRUD-API/scraper
npm install
npm run scrape
```

This writes:

| File | What's in it |
|------|--------------|
| `output/books.json` | the 60 validated, unique book records |
| `output/errors.json` | records that failed validation, with the reason (normally `[]`) |
| `output/run-report.json` | what happened in this run |
| `cache/` | saved HTML of every page fetched (gitignored) |

Other commands:

```bash
npm run scrape:broken   # same run plus one made-up book URL: proves a bad page is skipped, not fatal
npm test                # unit tests for the parser and the normalizers (no network)
```

The first run makes about 63 requests and takes about 40 seconds because of the politeness delay. A rerun reads everything from `cache/` and finishes in about a second. To fetch fresh copies, delete `cache/`.

## How it works

```
classify -> fetch (+cache) -> discover 3 catalogue pages -> extract 60 book pages
         -> normalize -> validate (Zod) -> store books.json / errors.json -> run-report.json
```

| File | Job |
|------|-----|
| `src/config.js` | All politeness settings in one place |
| `src/http.js` | Polite fetch: user-agent, timeout, status check, delay, disk cache |
| `src/parse.js` | Cheerio extraction for catalogue pages and book pages (pure functions, no network) |
| `src/normalize.js` | `"£51.77"` -> `51.77`, availability -> `in_stock` + `stock_count`, `"Three"` -> `3`, canonical URLs, de-duplication |
| `src/schema.js` | The Zod schema every record must pass before it's stored |
| `src/index.js` | Runs the pipeline, handles failures, writes the run report |

## Record schema

Every record in `books.json` is checked against this schema (`src/schema.js`). The raw text and the clean value sit side by side so you can always check the conversion.

| Field | Type | Notes |
|-------|------|-------|
| `title` | string | required |
| `product_url` | `https://` URL | **canonical identity**: one book = one URL = one record |
| `price_text` | string | raw, e.g. `"£51.77"` |
| `price_gbp` | number ≥ 0 | clean, e.g. `51.77` |
| `availability_text` | string | raw, e.g. `"In stock (22 available)"` |
| `in_stock` | boolean | |
| `stock_count` | integer or `null` | |
| `rating_text` | string | raw, e.g. `"Three"` |
| `rating` | integer 1–5 | |
| `description` | string or **`null`** | optional: `null` when the page has none, never invented |
| `source_page` | `https://` URL | the catalogue page the link was found on (provenance) |
| `fetched_at` | ISO date-time | when that page was actually downloaded (kept even when read from cache) |

A record that fails the schema goes to `errors.json` with the reason. It never reaches `books.json`.

## Politeness rules this scraper follows

- **Identifies itself:** `User-Agent: FlyRankInternship-A9/1.0 (+https://github.com/Fragkage/TODO---CRUD-API)`
- **Goes slowly:** at least **600 ms** between real requests. Cached pages need no delay because they never leave the computer.
- **Never waits forever:** a 10-second **timeout** on every request.
- **Checks the status code:** only `200` is a page. Anything else is a failed fetch, not HTML to parse.
- **Caches everything:** each page is saved to `cache/` the first time and read from disk after that, so 50 development runs feel like one visit to the site.
- **Retries only when it can help:** one retry after 2 s for timeouts, network errors and `5xx`. **Never** for `404` (the page doesn't exist) or `403` (the site said no).
- **Fixed scope:** the 3 catalogue pages and the books listed on them, found by following the site's own "next" link. No links are hardcoded.
- **Idempotent:** output files are rewritten on every run and de-duplicated by URL, so rerunning gives the same 60 records, not 120.

## One bad page doesn't kill the run

Every page is handled on its own. `npm run scrape:broken` adds a made-up URL (`.../this-book-does-not-exist_99999/index.html`). It returns `404`, gets logged and skipped without a retry, the 60 good records are still written, and the report shows `"failed_pages": 1`.

## Proof: a real run report

This is `output/run-report.json` from my clean rerun (`npm run scrape`). Every page came from the cache, so the site wasn't contacted at all. I ran `npm run scrape:broken` just before it, and that run fetched the pages and skipped the made-up URL with a 404.

```json
{
  "started_at": "2026-12-09T12:11:43.323Z",
  "finished_at": "2026-12-09T12:11:43.797Z",
  "duration_ms": 474,
  "broken_url_test": false,
  "catalogue_pages": 3,
  "discovered_urls": 60,
  "unique_urls": 60,
  "pages_fetched": 0,
  "cache_hits": 63,
  "detail_pages_parsed": 60,
  "valid_records": 60,
  "invalid_records": 0,
  "failed_pages": 0,
  "failures": []
}
```

The numbers: 3 catalogue pages, 60 unique books, 60 valid records, 0 invalid, 0 failed, and **0 requests to the site** on a rerun (63 cache hits, under half a second).

## Why no browser was needed

The book data is already in the HTML the server sends, so a plain HTTP request gets everything. A headless browser would only add time, memory and another thing that can break.

## Honest limitation

Selectors target Books to Scrape's current HTML (`.product_main`, `p.price_color`, `#product_description + p`). If the site's markup changed, fields would come back `null` and those records would land in `errors.json` instead of `books.json`. Nothing would break silently, but the scraper would need updating. It also only knows prices in GBP.

## Ethics note

Scraping is only fine when the site allows it, so I checked first and picked a sandbox built for practice. If an official API exists, I'd use that instead of scraping. I would never bypass logins, paywalls, CAPTCHAs or blocks, and I'd only collect the data I actually need. A polite scraper says who it is, goes slowly, and stops when it's told no.

## AI assistance

In line with the FlyRank honest-work policy: this scraper (code, tests and README) was written with help from **Claude (Anthropic)**. I ran it myself against the checkpoints, and the run report above is from my own run.
