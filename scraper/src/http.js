// Polite fetching with an on-disk cache.
// - identifies itself with a user-agent
// - times out
// - checks the status code (only 200 counts as a page)
// - waits between real requests; cached pages need no delay
// - saves every page it fetches, so development runs read from disk instead of the site

import { mkdir, readFile, writeFile } from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import { config } from './config.js';

export const stats = { fetched: 0, cacheHits: 0 };

let lastRequestAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// books.toscrape.com/catalogue/page-1.html -> cache/books.toscrape.com/catalogue__page-1.html
function cachePathFor(url) {
  const u = new URL(url);
  const name = u.pathname.replace(/^\//, '').replace(/\//g, '__') || 'index.html';
  return path.join(config.cacheDir, u.hostname, name);
}

// Thrown for anything that isn't a usable page. `retryable` says whether trying again could help.
export class FetchError extends Error {
  constructor(message, { status = null, retryable = false } = {}) {
    super(message);
    this.status = status;
    this.retryable = retryable;
  }
}

async function fetchFromSite(url) {
  // Politeness delay: only real network requests wait.
  const wait = lastRequestAt + config.delayMs - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  let res;
  try {
    res = await fetch(url, {
      headers: { 'User-Agent': config.userAgent },
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (err) {
    const timedOut = err.name === 'TimeoutError' || err.name === 'AbortError';
    throw new FetchError(timedOut ? `timeout after ${config.timeoutMs} ms` : `network error: ${err.message}`,
      { retryable: true });
  }

  if (res.status !== 200) {
    // 5xx: the server had a problem, one more try might work.
    // 404 / 403 / other 4xx: asking again won't change the answer.
    throw new FetchError(`HTTP ${res.status}`, { status: res.status, retryable: res.status >= 500 });
  }
  return res.text();
}

// Returns { html, fetchedAt, fromCache }.
export async function politeGet(url) {
  const file = cachePathFor(url);
  const metaFile = file + '.meta.json';

  if (existsSync(file) && existsSync(metaFile)) {
    const html = await readFile(file, 'utf-8');
    const meta = JSON.parse(await readFile(metaFile, 'utf-8'));
    stats.cacheHits++;
    console.log(`CACHE HIT  ${url}  (${Buffer.byteLength(html)} bytes)`);
    return { html, fetchedAt: meta.fetched_at, fromCache: true };
  }

  const html = await fetchFromSite(url);
  const fetchedAt = new Date().toISOString();
  stats.fetched++;
  console.log(`FETCH      ${url}  (200, ${Buffer.byteLength(html)} bytes)`);

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
  // Keep the receipt: when this copy was actually fetched (provenance survives the cache).
  await writeFile(metaFile, JSON.stringify({ url, status: 200, fetched_at: fetchedAt }, null, 2));
  return { html, fetchedAt, fromCache: false };
}
