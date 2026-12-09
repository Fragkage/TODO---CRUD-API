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
