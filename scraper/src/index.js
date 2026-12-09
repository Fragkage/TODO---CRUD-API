import { config } from './config.js';
import { politeGet } from './http.js';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { parseCataloguePage, parseBookPage } from './parse.js';
import { normalizeRecord, dedupeByUrl } from './normalize.js';
import { validateBook } from './schema.js';

// Stage 2: follow the catalogue's own "next" links for 3 pages and collect every book link.
async function discoverBookUrls() {
  const discovered = []; // { url, sourcePage }
  let pageUrl = config.startUrl;
  let cataloguePages = 0;

  while (pageUrl && cataloguePages < config.maxCataloguePages) {
    const { html } = await politeGet(pageUrl);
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

// Stage 3: open every book page and collect the raw record.
async function extractRawRecords(books) {
  const records = [];
  for (const { url, sourcePage } of books) {
    const { html, fetchedAt } = await politeGet(url);
    records.push(parseBookPage(html, { productUrl: url, sourcePage, fetchedAt }));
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

const { books } = await discoverBookUrls();
const raw = await extractRawRecords(books);
await cleanValidateStore(raw);
