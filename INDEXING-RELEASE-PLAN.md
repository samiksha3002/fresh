# Search Console indexing remediation — 20 December 2026

## Scope

Add 21 existing public information URLs to the regional sitemap: About, Contact, FAQ, Privacy Policy, Refund Policy, Shipping Policy and Terms of Service in US, GB and AU. All 21 have been verified live as HTTP 200, self-canonical, indexable and correctly annotated for the three regions. Their omission from the sitemap is a discovery gap, not proof of why Google excluded a URL.

All nine Search Console groups have been exported (331 rows, 329 distinct URLs). The audit includes 768 live URL requests, the existing 657 sitemap URLs, robots directives, canonical/hreflang tags and internal discovery. All existing sitemap pages pass the live indexability checks and are reachable from storefront navigation/pagination. Most reported canonical/noindex/404 cases are historical crawl records or intentional exclusions.

The release changes sitemap discovery only. Existing publication/availability gates and all account, cart, checkout, order, draft, redirect and query-filter exclusions remain unchanged. Unverified consultation pages and transaction-related helpers are not added. No backend deployment, migration, product, inventory, price, review or payment change is required. All storefront UI and the previous homepage/related-products release remain intact.

## Targets and rollback

Vercel team `kovea`; project `fresh` (`prj_r1vIAcX2jLLV6l01pagYFUBBl7w0`); root `backend/apps/storefront`; public domain `www.koveatouch.com`.

Baseline commit: `a201b622c7343043a7647958e5b367b7037585cc`. Rollback deployment: `dpl_HyPXfy1EkfxhyAtJZKnXvjEJRrFz` (`fresh-h2e6a5f5e-kovea.vercel.app`). Snapshot: `C:/Users/hp/kovea-indexing-backup-20261220` contains a complete Git bundle, tracked pending patches/copies and all 937 untracked files. Implementation is isolated in `C:/Users/hp/kovea-indexing-release`.

Stage a production-environment build with `--skip-domain`. Verify 678 unique sitemap entries, preservation of all 657 existing entries, reciprocal regional annotations, absence of private/gated routes, and storefront regressions. Request one consolidated approval before promoting that exact build. Roll back immediately if critical production checks fail.

## Search Console actions

The submitted sitemap currently reports Success, last read 19 December, 657 discovered pages. Verify the expanded sitemap after deployment and submit its existing canonical URL if a refresh is appropriate. Do not remove or replace the property or sitemap.

Do not restart the ongoing 404 or discovered-not-indexed validations (both started 9 December). Restart the failed noindex validation only after confirming the relevant eligible URLs are fixed and, if supported by the UI, restrict validation to the submitted sitemap so intentional filter exclusions are preserved. If the UI cannot safely scope it, leave it unchanged and report the reason. Do not validate intentional cart robots exclusions, redirects or encoded-path canonical alternatives as errors.

Request indexing for a small number of verified priority eligible URLs, stopping at Google's quota or any required manual challenge. Do not use Google's restricted Indexing API for storefront pages and do not bypass quotas. Google ultimately controls indexing and canonical selection.

## Completion

Verify the public domain, the 21 added URLs, sitemap contents and representative US/GB/AU storefront functionality. Preserve pending files while synchronizing GitHub main and the original `C:/Users/hp/fresh` repository. Deliver the row-level CSV, before/after evidence, Search Console action outcomes, intentional exclusions, Google-side delays and owner decisions in one final report.
