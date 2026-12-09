import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrice, parseAvailability, parseRating, canonicalUrl, dedupeByUrl, normalizeRecord } from '../src/normalize.js';

test('price: "£51.77" becomes the number 51.77', () => {
  assert.equal(parsePrice('£51.77'), 51.77);
  assert.equal(parsePrice('Â£51.77'), 51.77); // mis-decoded pound sign still parses
  assert.equal(parsePrice('£1,234.50'), 1234.5);
});

test('price: text with no number becomes null (validation then rejects it)', () => {
  assert.equal(parsePrice('free!'), null);
  assert.equal(parsePrice(null), null);
});

test('availability: stock flag and count', () => {
  assert.deepEqual(parseAvailability('In stock (22 available)'), { in_stock: true, stock_count: 22 });
  assert.deepEqual(parseAvailability('Out of stock'), { in_stock: false, stock_count: null });
});

test('rating word becomes 1-5', () => {
  assert.equal(parseRating('Three'), 3);
  assert.equal(parseRating('five'), 5);
  assert.equal(parseRating('Seven'), null);
});

test('relative link resolved against its page gives an absolute canonical URL', () => {
  const abs = new URL('../a-light-in-the-attic_1000/index.html', 'https://books.toscrape.com/catalogue/page-2.html').href;
  assert.equal(abs, 'https://books.toscrape.com/a-light-in-the-attic_1000/index.html');
  assert.equal(canonicalUrl('https://BOOKS.toscrape.com/catalogue/x_1/index.html#top'),
    'https://books.toscrape.com/catalogue/x_1/index.html');
});

test('duplicate URLs count once', () => {
  const recs = [{ product_url: 'https://a/1' }, { product_url: 'https://a/2' }, { product_url: 'https://a/1' }];
  assert.equal(dedupeByUrl(recs).length, 2);
});

test('missing description stays null, never invented', () => {
  const r = normalizeRecord({ title: 'T', product_url: 'https://a/1', price_text: '£1.00',
    availability_text: 'In stock (1 available)', rating_text: 'One', description: null,
    source_page: 'https://a/p', fetched_at: '2026-12-09T00:00:00.000Z' });
  assert.equal(r.description, null);
  assert.equal(r.price_gbp, 1);
});
