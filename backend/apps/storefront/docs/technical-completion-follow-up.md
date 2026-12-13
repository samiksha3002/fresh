# Technical completion follow-up

Baseline: `d61fb05`, branch `feature/kovea-technical-completion`. Earlier responsive hero assets, schema helpers and product identifier gates are unchanged.

## Privacy references

Updated the privacy policy to Kovea Touch and its canonical site. The support email `support@koveatouch.com` and WhatsApp `+91 86687 82155` are verified on the [public contact page](https://www.koveatouch.com/us/contact). Removed inherited Shopify hosting/account/cookie statements and the unverified postal address. Cookie copy describes the existing opt-in analytics and disabled advertising controls; no new legal entity, postal address or unsupported GPC behavior is asserted. The policy date is December 13, 2026.

## GA4 ecommerce

The implemented storefront funnel covers `view_item_list`, `select_item`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, and `purchase`, following [GA4 ecommerce event guidance](https://developers.google.com/analytics/devguides/collection/ga4/ecommerce).

Item names come only from catalog product titles / line `product_title`, never customer-entered line titles. Quantities and values use actual cart/product fields in Medusa major units; cart/order values exclude tax and shipping. The outgoing boundary still discards unapproved fields. Purchase transaction locking and persistent hashed deduplication are retained. Page impression deduplication also survives component remounts and variant query updates; actual pathname navigation resets the page-visit guard. A production browser test exposed repeated product views during client updates, which this guard suppresses.

List events observe visible existing product links without adding layout wrappers; each card emits a list impression with its own item. Selection clicks are never queued for later consent. Cart quantity changes and removals emit only after successful mutations; additions use the returned cart. Checkout shipping/payment events occur after successful submissions, with bounded process-memory repeat guards. No addresses, payment details, free-form shipping labels, customer names, emails or query strings are added to analytics. Advertising consent remains denied. No refund/promotion events are fabricated: the storefront has no corresponding successful refund or promotion-management flow.

## IndexNow approved-change workflow

Implemented the [IndexNow ownership and submission protocol](https://www.indexnow.org/documentation):

- `GET /indexnow-key.txt` serves a generated public ownership key, as UTF-8 text, without geo redirects or cart-cookie creation. This public proof is separate from the submission credential.
- `POST /api/indexnow` requires `Authorization: Bearer <INDEXNOW_SUBMISSION_SECRET>` (at least 32 characters) and `INDEXNOW_ENABLED=true`. Both are server-only environment settings. Submissions default to disabled. No environment files have been changed.
- An approved publisher/release process calls the endpoint **after** approved content is publicly changed, with JSON `{ "approved": true, "changes": [{ "url": "https://www.koveatouch.com/us/blog/example-slug", "action": "updated" }] }`. Use `deleted` only after an approved removal is public.
- The handler allows at most 100 changes and a 32 KiB body. It rejects foreign hosts, private routes, query strings, fragments, unsupported regions and conflicting changes. URL batches are deduplicated.
- Before submitting anything, the handler verifies the exact key on the canonical public host, then requires updated pages to return HTTP 200 with a matching canonical and no noindex restriction. Deleted pages must return 404/410. Redirects and outages fail closed. Credentials and cookies are never forwarded to public fetches or IndexNow.
- Only the fixed `https://api.indexnow.org/indexnow` endpoint is called, with the canonical host and explicit root key location. HTTP 202 is reported as verification pending, rather than claiming completed ownership verification/indexing.
- Process-local concurrent/recent-batch deduplication and a 10-batch/minute rate guard limit accidental repeat calls. These are deliberately not represented as durable or distributed deduplication. Failed/pending requests can be retried by the approved publishing process; no DB or queue infrastructure is added.

No actual IndexNow submission was performed. Public ownership verification cannot complete until the key route is deployed; deployment is outside this task. Activation also requires the server-only settings above. This endpoint does not infer human approval from a draft save, automatically submit every catalog edit, or submit unrelated sitemap URLs.

## Live catalog evidence

The local environment API was unreachable, but the existing release records identified `fresh-rmed.onrender.com`. Read-only public Store API requests checked all **158** public products across two pages. There are **113** nonempty variant SKUs, and **zero** EAN/UPC/barcode/MPN values or brand/manufacturer identifier metadata. Existing SKU/schema handling is retained; no additional identifiers or verification flags are invented or written. No database changes were made.

## Validation

Artifacts and local harnesses: `C:/Users/hp/kovea-technical-checks/phase2-*`.

- Full storefront regression suite: **203 passed**; focused ecommerce/IndexNow checks: **16 passed**, including transaction/page deduplication and public-key/rate-limit behavior.
- `pnpm exec tsc --noEmit`: passed.
- Production build: passed, including Next's type validation. Existing Tailwind ambiguity warnings are unchanged.

- Final production browser smoke: passed visible list impression, one-time readiness retries, one selection and one product view after navigation, catalog `item_name`, sanitized paths, and consent withdrawal across navigation. Google collection hosts were blocked; no real analytics payloads were transmitted during testing.
- Production HTTP smoke: direct UTF-8 ownership proof without a cart cookie; the public IndexNow key cannot authorize submission; corrected privacy pages passed for US, GB and AU.
- Earlier hero assets/components, product JSON-LD, organization/breadcrumb helpers and article schema remain unchanged from `d61fb05`. No dependency, lockfile, backend-service, environment, deployment or database changes were made.

## Remaining activation requirement

Live IndexNow ownership validation/submission awaits deployment of the committed proof route and configuration of the server-only submission settings. No deployment or external IndexNow submissions were performed under this local-only task. The live catalog check completed successfully; there are no additional populated identifiers to add.
