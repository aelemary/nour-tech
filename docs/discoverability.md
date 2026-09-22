# Search and AI discoverability

## Implemented

- Home, catalog, and product pages send real product content and links in the initial HTML. JavaScript reuses that data, avoiding duplicate catalog requests. Everyone receives the same content, including crawlers.
- Product and breadcrumb JSON-LD, category ItemList data, store and WebSite entities, canonical URLs, descriptive titles, Open Graph metadata, and English/Arabic store information.
- Public pages and assets are accessible to generic search and AI crawlers. `/robots.txt` advertises the sitemap. Account, admin, cart, login, signup, and checkout responses carry `X-Robots-Tag: noindex, nofollow`. Robots rules are not access control; server authorization still protects private data.
- Search and filtered catalog URLs are noindex with category canonicals. Unknown products return 404. Database outages return 503 with Retry-After instead of an empty, indexable page.
- The sitemap and merchant feed paginate through the database instead of silently stopping at the default row cap. The sitemap omits modification dates because the database has no reliable product-update timestamp. Creation time is not a truthful replacement for last modification.
- Missing/invalid prices are excluded from offers and the shopping feed. Internal IDs and display names are no longer passed off as manufacturer part numbers. No reviews, ratings, GTINs, or awards are invented.
- `/llms.txt` is an optional human-readable directory. It is not a ranking signal or a guarantee that AI services will read or cite the site.

## After deployment: account access required

1. Verify ownership of `https://nourtecheg.com/` in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters/). Use DNS verification or their exact supplied verification file/token; never fabricate one.
2. Submit `https://nourtecheg.com/sitemap.xml` in both accounts. Inspect the home page, each category, and representative product URLs. Confirm crawling is allowed, Google selects the intended canonical, and the rendered product name and price match.
3. Check product pages with [Google's Rich Results Test](https://search.google.com/test/rich-results). Track indexing and product enhancement reports after recrawling.
4. If using Google Merchant Center, verify/claim the domain and configure `https://nourtecheg.com/merchant-feed.xml` as a scheduled source where eligible. Confirm shipping and returns against the published policy. Add verified manufacturer GTIN/MPN data to the product model before submitting fields that require it; do not set `identifier_exists=no` merely because the store lacks the identifiers. Review account diagnostics and regional eligibility.
5. Check hosting/CDN/firewall rules: crawlers need access to pages, styles, images, robots, and sitemap without login or a bot challenge. A permissive robots file cannot override a hosting block.
6. Keep actual stock, prices, warranty, shipping, contact details, and policy text current. The current store model assumes every listed product is new and in stock; remove unavailable listings until explicit stock tracking exists. The home page's store metadata and contact fallbacks use existing business details and must be updated if those change.
7. Maintain consistent business details on verified social profiles and any eligible local business listing. Publish useful, original hardware guidance based on actual stock and customer questions. Monitor Search Console impressions/clicks, Bing crawl reports and AI Performance when available, and real referral traffic.

These account submissions and deployment are not performed by the code changes. Search engines choose whether and when to index or cite a site; no implementation can promise rankings or inclusion in AI answers.

## Sources used

- [Google: optimizing for generative AI search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) — focus on crawlable, useful content and established search fundamentals.
- [Google: product structured data](https://developers.google.com/search/docs/appearance/structured-data/product) — product eligibility and structured-data guidance.
- [Google: correct product identifiers](https://support.google.com/merchants/answer/160161) — only supply genuine manufacturer identifiers.
- [Bing Webmaster Guidelines](https://www.bing.com/webmasters/help/bing-webmaster-guidelines-30fba23a) — crawlability, sitemaps, content quality, and AI search visibility.
