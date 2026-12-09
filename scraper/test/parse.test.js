import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { parseCataloguePage, parseBookPage } from '../src/parse.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf-8');
const PAGE1 = 'https://books.toscrape.com/catalogue/page-1.html';

test('catalogue: relative book links become absolute, next link is found', () => {
  const { bookUrls, nextUrl } = parseCataloguePage(fixture('catalogue.html'), PAGE1);
  assert.deepEqual(bookUrls, [
    'https://books.toscrape.com/catalogue/a-light-in-the-attic_1000/index.html',
    'https://books.toscrape.com/catalogue/tipping-the-velvet_999/index.html',
  ]);
  assert.equal(nextUrl, 'https://books.toscrape.com/catalogue/page-2.html');
});

test('book page: missing description is null, whitespace cleaned, price taken from the product area only', () => {
  const rec = parseBookPage(fixture('book-no-description.html'), {
    productUrl: 'https://books.toscrape.com/catalogue/x_1/index.html', sourcePage: PAGE1,
    fetchedAt: '2026-12-09T00:00:00.000Z',
  });
  assert.equal(rec.title, 'A Book With No Description');
  assert.equal(rec.price_text, '£12.50'); // not the £99.99 in the table below
  assert.equal(rec.availability_text, 'In stock (3 available)');
  assert.equal(rec.rating_text, 'Four');
  assert.equal(rec.description, null);
  assert.equal(Object.keys(rec).length, 8);
});

test('malformed page: nothing found gives nulls instead of a crash', () => {
  const rec = parseBookPage('<html><body><p>oops</p>', { productUrl: 'https://x/1', sourcePage: PAGE1, fetchedAt: 'now' });
  assert.equal(rec.title, null);
  assert.equal(rec.price_text, null);
});
