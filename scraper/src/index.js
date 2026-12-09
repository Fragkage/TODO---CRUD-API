import { config } from './config.js';
import { politeGet } from './http.js';

// Stage 1: fetch the first catalogue page once, then read it from the cache.
const { html, fromCache } = await politeGet(config.startUrl);
console.log(`${fromCache ? 'read from cache' : 'fetched'}: ${html.length} characters`);
