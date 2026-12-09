// HTML extraction. Pure functions: HTML string in, plain data out. No network here.
import * as cheerio from 'cheerio';

// Catalogue page -> absolute book URLs + the absolute URL of the "next" page (or null).
export function parseCataloguePage(html, pageUrl) {
  const $ = cheerio.load(html);

  const bookUrls = $('article.product_pod h3 a')
    .map((_, a) => $(a).attr('href'))
    .get()
    .filter(Boolean)
    // Relative links like "a-light-in-the-attic_1000/index.html" -> absolute, using the URL tools
    // (never by gluing strings together).
    .map((href) => new URL(href, pageUrl).href);

  const nextHref = $('li.next a').attr('href');
  const nextUrl = nextHref ? new URL(nextHref, pageUrl).href : null;

  return { bookUrls, nextUrl };
}

const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim() || null;

// Book page -> the eight raw fields (text exactly as shown, no conversion yet).
// Selectors aim at the product area only, never "the first thing that looks like a price" in the whole page.
export function parseBookPage(html, { productUrl, sourcePage, fetchedAt }) {
  const $ = cheerio.load(html);
  const main = $('.product_main');

  const ratingClass = main.find('p.star-rating').attr('class') ?? '';
  const ratingWord = ratingClass.split(/\s+/).find((c) => c && c !== 'star-rating');

  // Some books have no description: store null, never invent text.
  const descriptionEl = $('#product_description').next('p');

  return {
    title: clean(main.find('h1').first().text()),
    product_url: productUrl,
    price_text: clean(main.find('p.price_color').first().text()),
    availability_text: clean(main.find('p.availability').first().text()),
    rating_text: ratingWord ?? null,
    description: descriptionEl.length ? clean(descriptionEl.text()) : null,
    source_page: sourcePage,
    fetched_at: fetchedAt,
  };
}
