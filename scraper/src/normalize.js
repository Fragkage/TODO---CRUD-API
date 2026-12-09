// Turning raw text into clean values. Pure functions with no I/O, so they're easy to unit test.

// "£51.77" -> 51.77. Anything that isn't a clean amount -> null (and then validation rejects it).
export function parsePrice(text) {
  if (typeof text !== 'string') return null;
  const match = text.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const value = Number(match[0]);
  return Number.isFinite(value) ? value : null;
}

// "In stock (22 available)" -> { in_stock: true, stock_count: 22 }
export function parseAvailability(text) {
  if (typeof text !== 'string') return { in_stock: null, stock_count: null };
  const inStock = /in stock/i.test(text) ? true : /out of stock/i.test(text) ? false : null;
  const count = text.match(/\((\d+)\s+available\)/i);
  return { in_stock: inStock, stock_count: count ? Number(count[1]) : null };
}

const RATING_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5 };

// "Three" -> 3
export function parseRating(text) {
  if (typeof text !== 'string') return null;
  return RATING_WORDS[text.trim().toLowerCase()] ?? null;
}

// Canonical URL = a book's identity. Normalises the host case, drops #fragments, and resolves ./ and ../
export function canonicalUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    return u.href;
  } catch {
    return null;
  }
}

// Raw record -> clean record. The raw text stays next to the clean value so it can always be checked.
export function normalizeRecord(raw) {
  const { in_stock, stock_count } = parseAvailability(raw.availability_text);
  return {
    title: raw.title,
    product_url: canonicalUrl(raw.product_url),
    price_text: raw.price_text,
    price_gbp: parsePrice(raw.price_text),
    availability_text: raw.availability_text,
    in_stock,
    stock_count,
    rating_text: raw.rating_text,
    rating: parseRating(raw.rating_text),
    description: raw.description ?? null,
    source_page: raw.source_page,
    fetched_at: raw.fetched_at,
  };
}

// Keep the first record for each canonical URL, so the same book counts once.
export function dedupeByUrl(records) {
  return [...new Map(records.map((r) => [r.product_url, r])).values()];
}
