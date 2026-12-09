import { config } from './config.js';
import { politeGet } from './http.js';
import { parseCataloguePage } from './parse.js';

// Stage 2: follow the catalogue's own "next" links for 3 pages and collect every book link.
async function discoverBookUrls() {
  const discovered = [];
  let pageUrl = config.startUrl;
  let cataloguePages = 0;

  while (pageUrl && cataloguePages < config.maxCataloguePages) {
    const { html } = await politeGet(pageUrl);
    const { bookUrls, nextUrl } = parseCataloguePage(html, pageUrl);
    discovered.push(...bookUrls);
    cataloguePages++;
    pageUrl = nextUrl; // let the site say what the next page is; never hardcode links
  }

  const unique = [...new Set(discovered)];
  console.log(`catalogue_pages=${cataloguePages}, discovered=${discovered.length}, unique_urls=${unique.length}`);
  return { cataloguePages, discovered: discovered.length, urls: unique };
}

await discoverBookUrls();
