# Public blog

The journal lives at `/{countryCode}/blog` and articles at
`/{countryCode}/blog/{slug}`. Existing country middleware and the country layout
validate the country; country-less `/blog` URLs receive the standard redirect.
Header, mobile menu and footer navigation use the existing localized link.

The listing uses 12 articles per page, a featured first story, accessible
pagination, responsive cards and the storefront's Kovea color tokens. Covers have
alt text and an accessible fallback for absent, invalid or failed images. The
`(index)` route group keeps the listing loading skeleton from wrapping article
validation, so unpublished articles return an actual 404 before streaming.

## Public data and caching

`lib/data/blog.ts` uses only `/store/blog-posts` and `/store/blog-posts/:slug`
through the existing SDK and publishable key. No admin/customer credentials are
added. Responses are validated and nonpublished articles are never rendered.
404 means missing/unpublished; malformed responses and upstream failures use the
retry error boundary rather than a successful empty state.

The first listing page and articles are shared, like the other public pages: they
are saved and refreshed in the background at most every 60 seconds, so an
unpublished article disappears within about a minute of the next visit, or at
once through `/api/revalidate`. If a refresh fails, the last complete page stays.
Later listing pages, and shoppers with a cart or login, still read live data with
a 10 second abort signal. React `cache` deduplicates metadata
and content reads within a render. Existing region/product cache conventions
are preserved. Next's framework control-flow errors are rethrown. Open pages and
browser history are not a live subscription to publication changes.

The sitemap reads every published article in batches of 100 and adds its URL
and modification date for supported countries intersected with actual regions.
It preserves existing commerce URLs. The sitemap is saved and
refreshed in the background at most every five minutes; if a refresh fails, the
last complete sitemap stays in place.

## Markdown and product links

Markdown is rendered on the server using `markdown-it`, with raw HTML disabled,
unsafe URL schemes rejected, external links isolated and inline images shown as
escaped alt text. Article covers provide the primary editorial image. Content
h1s become h2s so the article title remains the page's only h1.

Authors can add a product link such as `[Gentle cleanser](/products/gentle-cleanser)`.
Links to storefront products, categories, collections, store and blog pages use
the current country, including links originally authored with another country.
Up to four explicitly linked product handles are looked up through the existing
regional public product API and shown as relevant product cards. Unavailable
products or product API errors do not break the article. The shop callout remains
available when no products are linked; no unrelated recommendations are invented.

## SEO and checks

Each page has a canonical on `https://www.koveatouch.com`. Listing pagination has
distinct canonicals; article canonicals exclude incidental query parameters.
Articles use editorial SEO fields with fallbacks, Open Graph article metadata,
Twitter metadata and safely escaped BlogPosting JSON-LD. Missing/unpublished
articles use Next `notFound` and noindex. As with other Next loading boundaries,
an error after the listing begins streaming can retain HTTP 200 while Next
renders the error or not-found boundary; article validation blocks before streaming.

From the backend workspace root:

```powershell
corepack pnpm --filter ./apps/storefront run test:blog
corepack pnpm --filter ./apps/storefront run test:blog:integration
corepack pnpm --filter ./apps/storefront run typecheck:blog
corepack pnpm --filter ./apps/storefront exec node --test tests/*.test.cjs
```

The integration check copies the actual blog routes, data helpers, styles,
middleware, country layout and sitemap into an OS temporary directory. It builds
and starts a production Next runtime against loopback-only API fixtures. It does
not load app environment files, write app build output, contact production, or
use a database. Type/lint validation in that isolated build is skipped because
the broader existing storefront has unrelated validation failures; blog sources
are checked separately with TypeScript.
