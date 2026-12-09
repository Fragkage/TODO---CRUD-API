// The polite scraper: fetch -> extract -> normalize -> validate -> store -> report.
// Run:  npm run scrape          (normal run)
//       npm run scrape:broken   (adds one made-up book URL to prove a bad page can't kill the run)

import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { config } from './config.js';
import { politeGet, stats as httpStats } from './http.js';
import { parseCataloguePage, parseBookPage } from './parse.js';
import { normalizeRecord, dedupeByUrl } from './normalize.js';
import { validateBook } from './schema.js';

const BROKEN_URL = 'https://books.toscrape.com/catalogue/this-book-does-not-exist_99999/index.html';
const withBrokenUrl = process.argv.includes('--with-broken-url');

const startedAt = new Date();
const failures = []; // { url, stage, error, status }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One retry, and only when it could help: timeouts, network errors and 5xx.
// Never retry 404 (the page doesn't exist) or 403 (the site said no).
async function getWithOneRetry(url) {
  try {
    return await politeGet(url);
  } catch (err) {
    if (!err.retryable) throw err;
    console.log(`RETRY      ${url}  (${err.message})`);
    await sleep(2000);
    return politeGet(url);
  }
}

// Stage 2: follow the catalogue's own "next" links for 3 pages and collect every book link.
async function discoverBookUrls() {
  const discovered = []; // { url, sourcePage }
  let pageUrl = config.startUrl;
  let cataloguePages = 0;

  while (pageUrl && cataloguePages < config.maxCataloguePages) {
    let html;
    try {
      ({ html } = await getWithOneRetry(pageUrl));
    } catch (err) {
      // Without this catalogue page there is no "next" link to follow, so discovery stops here,
      // but everything found so far is still scraped.
      failures.push({ url: pageUrl, stage: 'catalogue', error: err.message, status: err.status ?? null });
      console.log(`FAILED     ${pageUrl}  (${err.message})`);
      break;
    }
    const { bookUrls, nextUrl } = parseCataloguePage(html, pageUrl);
    discovered.push(...bookUrls.map((url) => ({ url, sourcePage: pageUrl })));
    cataloguePages++;
    pageUrl = nextUrl; // let the site say what the next page is; never hardcode links
  }

  // Remove duplicate links (keep the first page each book was seen on).
  const unique = [...new Map(discovered.map((d) => [d.url, d])).values()];
  console.log(`catalogue_pages=${cataloguePages}, discovered=${discovered.length}, unique_urls=${unique.length}`);
  return { cataloguePages, discovered: discovered.length, books: unique };
}

// Stage 3 + 5: open every book page. Each page is handled on its own: one broken page is logged
// and skipped, and the rest of the run carries on.
async function extractRawRecords(books) {
  const records = [];
  for (const { url, sourcePage } of books) {
    try {
      const { html, fetchedAt } = await getWithOneRetry(url);
      records.push(parseBookPage(html, { productUrl: url, sourcePage, fetchedAt }));
    } catch (err) {
      failures.push({ url, stage: 'detail', error: err.message, status: err.status ?? null });
      console.log(`FAILED     ${url}  (${err.message}) - skipped`);
    }
  }
  console.log(`detail_pages=${records.length}`);
  return records;
}

// Stage 4: clean -> validate -> store. Bad records go to errors.json with a reason, never into books.json.
async function cleanValidateStore(rawRecords) {
  const valid = [];
  const invalid = [];
  for (const raw of rawRecords) {
    const result = validateBook(normalizeRecord(raw));
    if (result.ok) valid.push(result.record);
    else invalid.push({ product_url: raw.product_url, reason: result.reason, raw });
  }

  // Same book twice -> counted once. The files are rewritten on every run, so a rerun gives
  // the same 60 records, not 120 (idempotency).
  const books = dedupeByUrl(valid);
  await mkdir(config.outputDir, { recursive: true });
  await writeFile(path.join(config.outputDir, 'books.json'), JSON.stringify(books, null, 2) + '\n');
  await writeFile(path.join(config.outputDir, 'errors.json'), JSON.stringify(invalid, null, 2) + '\n');
  console.log(`valid_records=${books.length}, invalid_records=${invalid.length}`);
  return { books, invalid };
}

// Stage 5: every run ends with a few honest numbers.
async function writeRunReport(summary) {
  const finishedAt = new Date();
  const report = {
    started_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    duration_ms: finishedAt - startedAt,
    broken_url_test: withBrokenUrl,
    catalogue_pages: summary.cataloguePages,
    discovered_urls: summary.discovered,
    unique_urls: summary.uniqueUrls,
    pages_fetched: httpStats.fetched,
    cache_hits: httpStats.cacheHits,
    detail_pages_parsed: summary.detailPages,
    valid_records: summary.valid,
    invalid_records: summary.invalid,
    failed_pages: failures.length,
    failures,
  };
  await mkdir(config.outputDir, { recursive: true });
  await writeFile(path.join(config.outputDir, 'run-report.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

const discovery = await discoverBookUrls();
const toScrape = [...discovery.books];
if (withBrokenUrl) {
  console.log(`TEST       adding a made-up book URL on purpose: ${BROKEN_URL}`);
  toScrape.push({ url: BROKEN_URL, sourcePage: config.startUrl });
}

const raw = await extractRawRecords(toScrape);
const { books, invalid } = await cleanValidateStore(raw);
const report = await writeRunReport({
  cataloguePages: discovery.cataloguePages,
  discovered: discovery.discovered,
  uniqueUrls: discovery.books.length,
  detailPages: raw.length,
  valid: books.length,
  invalid: invalid.length,
});

console.log(
  `\nDone in ${(report.duration_ms / 1000).toFixed(1)} s: ${report.valid_records} valid, ` +
  `${report.invalid_records} invalid, ${report.failed_pages} failed pages, ` +
  `${report.pages_fetched} fetched, ${report.cache_hits} from cache. See output/run-report.json`,
);
