// Every politeness rule lives in one place, so it's easy to see and to change.
export const config = {
  startUrl: 'https://books.toscrape.com/catalogue/page-1.html',
  maxCataloguePages: 3,

  // An honest user-agent: a site owner who sees this in their logs can find out who we are.
  userAgent: 'FlyRankInternship-A9/1.0 (+https://github.com/Fragkage/TODO---CRUD-API)',

  timeoutMs: 10_000, // give up on a request after 10 s, never wait forever
  delayMs: 600,      // wait at least this long between real requests to the site (brief: >= 500 ms)

  cacheDir: 'cache',
  outputDir: 'output',
};
