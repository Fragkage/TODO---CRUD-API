import { config } from './config.js';
import { politeGet } from './http.js';
import { parseCataloguePage, parseBookPage } from './parse.js';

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

const { books } = await discoverBookUrls();
const raw = await extractRawRecords(books);
console.log(JSON.stringify(raw[0], null, 2));
