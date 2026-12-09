# The polite scraper

FlyRank Internship · Backend AI Engineering · W5 · A9

## Target classification

| Question | Answer |
|----------|--------|
| **Which site?** | [Books to Scrape](https://books.toscrape.com), part of [toscrape.com](https://toscrape.com) |
| **Why this site?** | toscrape.com describes itself as a *web scraping sandbox*: a fake bookstore built so people can practise scraping. That statement on its own page is the permission to automate it. |
| **How much?** | Only the **first 3 catalogue pages** (`page-1.html` to `page-3.html`), which list **60 books**, plus each of those 60 book pages. That's 63 page requests on a clean run, and close to 0 on a rerun because pages are cached. |
| **What data?** | Public catalogue facts for each book: title, product URL, price, availability, star rating and description. No personal data, no accounts, nothing behind a login. |
| **robots.txt** | Requested `https://books.toscrape.com/robots.txt` once: **no robots file found** (the server returns a 404 page). A missing file isn't permission. The permission comes from the sandbox statement above. |
| **Why it's appropriate** | The site exists for exactly this exercise, the scope is small and fixed, and the scraper is slow and identifies itself. |

**I will not reuse this code on another site without checking its rules and terms first.**
