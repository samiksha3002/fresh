# Pay Later checkout release

Status: implementation prepared; no production deployment, region mutation, payment-mode change, production order or actual fulfillment is authorized by this file.

## Production baselines and scope

- Storefront: Vercel project fresh, production main commit fbe6bc9252fea943c565de331e7a03e159ad6406.
- Backend: Render fresh (srv-db2k0sgm7kps73914qeg), configured branch perf-virginia, actual live commit 19c08f288b44f0dc7f10ec8ebb8779600bc1cf74.
- Backend implementation branch: implementation/pay-later-backend-20261227, based on the actual live backend commit, including SMTP, blog/n8n, reviews and privacy fixes.
- Storefront implementation branch: implementation/pay-later-storefront-20261227, based on the actual live main commit.
- Existing pending changes in the original workspace were not included.
- No catalog, product price, inventory quantity, publication, category, SEO, sitemap, authentication or contact-form changes.
- A pnpm-generated storefront workspace lockfile correction adds only its already-declared SMTP dependencies.

## Implemented flow

The backend is the source of truth for CHECKOUT_PAYMENT_MODE. Unset or online preserves the existing payment flow. pay_later enables the single-page checkout and rejects other Store payment sessions and direct legacy completion. Unknown nonempty mode values fail closed.

The quote endpoint validates contact/address/market, refreshes existing prices, promotions and tax calculations, lists eligible shipping options, applies the chosen option and stores a 15-minute server-side quote. The lowest-priced eligible method is the default. No prices or totals submitted by the browser are trusted.

Place Order compares a fresh cart and shipping rate with the stored quote, then uses Medusa completeCartWorkflow. The workflow revalidates the completion snapshot and reserves inventory. A changed cart or quote requires review. Per-cart locking and Medusa's order_cart link recover concurrent/repeated requests and crashes without a second order. Customer identity, address, delivery method and notes are preserved.

Payment states:
- New order: PaymentSession pending_authorization; PaymentCollection awaiting; explicit metadata payment_state awaiting_payment. No captured payment, payment transaction or fulfillment is fabricated.
- After an authenticated administrator verifies receipt: the existing order widget requires an external reference and explicit confirmation. Supported authorization and capture workflows record that receipt using a provider that makes no gateway or banking call. The operation is idempotent and records the administrator.
- Unpaid fulfillment is blocked by actual payment collection state. Existing Admin cancellation releases inventory reservations. Existing fulfillment and tracking tools remain available after payment recording.
- Online gateway files, credentials and existing provider links are retained. Changing the central mode to online restores the legacy checkout; no checkout rewrite is required.

The browser receives an HTTP-only, SameSite=Strict receipt cookie after confirmed completion. Cart cookies are cleared only then. The receipt page contains no customer details, tokens or order identifiers in its URL. An ambiguous HTTP response can be retried to recover the same order.

## Notifications

Existing Hostinger SMTP handles both business and customer emails.
- Business: koveatouchofficial@gmail.com; subject New Order Received ? KT-[display_id] ? Payment Pending; validated customer Reply-To.
- Customer: submitted email address, official contact information and clear payment/dispatch caveats.
- Both include authoritative items, SKU, variant/size, prices, quantities, addresses and totals. Business email includes an authenticated Medusa Admin link.
- No unauthenticated email tracking link is introduced.

Order creation never depends on email delivery. PostgreSQL stores per-order/per-recipient delivery state. A subscriber sends after order placement; a bounded scheduled reconciliation/retry job recovers missed enqueueing or a crash after order creation. Automatic delivery attempts are limited to three for confirmed SMTP failures. Successful deliveries are not resent. Admin can authorize another bounded retry batch.

SMTP cannot prove exactly-once delivery after a lost server acknowledgement. Such sends become uncertain and are not blindly resent. The order widget requires the administrator to confirm delivered or confirm not delivered before resolving/retrying. Medusa success records and deterministic message IDs aid reconciliation.

Real order-email delivery is not claimed by local mock-transport tests. Existing Hostinger authentication and real official-inbox delivery were verified in the preceding email repair. A production order/email smoke test requires separate approval.

## Verification

Targeted checks and reports are summarized in the accompanying final implementation report:
- Real local PostgreSQL / Medusa HTTP integration: USD/GBP/AUD totals and taxes; unpaid orders; concurrent retries; inventory reservations and cancellation; authoritative quote changes; authenticated customers; discounts; Admin payment recording and authorization; gateway enforcement; email retries and reconciliation.
- New proxy/validation tests: same-origin enforcement, cookie-owned cart, body limits, no cart loss on failures, private receipts, retry recovery.
- Built-storefront browser tests: desktop/mobile in all three markets, automatic shipping, recovery, duplicate clicks, confirmation, gateway hiding, member session forwarding and no personal information in URLs.
- Backend build includes generated types, Medusa lint, backend compilation and Admin widget build. Existing business-email lint warnings are outside this change.
- Storefront production build includes type checks and all existing static pages.
- No production orders or actual fulfillment.

Local verification runner (from repository root):
  node backend/apps/backend/tools/checkout-verify.cjs test
  node backend/apps/backend/tools/checkout-verify.cjs build
The runner uses only a disposable local PostgreSQL database at localhost:15433 with synthetic credentials, unsets SMTP/Redis credentials and never loads production environment files. On this Windows host localhost resolves to IPv6, so the test container binds [::1]:15433. Keep this runner for local verification only.

Storefront checks (from backend/apps/storefront):
  node tests/pay-later.test.cjs
  node tests/business-contact.test.cjs
  PLAYWRIGHT_MODULE=<existing-playwright-path> CHECKOUT_BROWSER_OUTPUT=<local-report-directory> node tests/pay-later-browser.cjs
Browser tests require an existing production build; every checkout API request uses a loopback mock, synthetic carts and fresh browser profiles.

## Exact release sequence ? approval required

1. Review both scoped commits and preserve their parent histories. Fetch before merging and stop for review if the actual production heads have changed.
2. Merge the backend implementation branch into perf-virginia, preserving live parent 19c08f2. Do not apply only the new commit onto old origin/perf-virginia (which predates the working SMTP deployment).
3. Keep CHECKOUT_PAYMENT_MODE unset or online. Deploy the approved backend commit to Render first using its existing build/start configuration. Do not change SMTP, Redis, S3 or gateway secrets.
4. Run the additive checkout migrations against production through Render Shell, from the built server directory:
     node ../../node_modules/@medusajs/cli/cli.js db:migrate
   No existing migration is edited. The new checkout tables, durable queue checkpoint and receipt-token index are additive. Do not run migration rollback/down against live orders.
5. Verify backend health and GET /store/checkout-config with the existing publishable key: mode must remain online. Verify existing contact delivery and Admin loading. Do not create an order without approval.
6. Merge the storefront implementation branch into main. Build a Vercel preview against the compatible backend, verify it, then promote that exact approved production build. While mode is online it retains the prior checkout and hides the dormant new provider.
7. After explicit payment-configuration approval, enable the new provider on the existing three market regions. In Render Shell from the built server directory:
     KOVEA_APPROVE_MANUAL_PAYMENT_REGIONS=yes node ../../node_modules/@medusajs/cli/cli.js exec src/scripts/configure-pay-later-regions.js
   The script validates all market currencies before writing, adds pp_kovea-pay-later_manual and preserves every other provider link and all shipping/tax rules. The approval flag is command-scoped; do not save it as a permanent environment variable.
8. Set only CHECKOUT_PAYMENT_MODE=pay_later on Render and deploy the existing approved backend build. Confirm the active config endpoint reports pay_later before public checkout verification. No Vercel rebuild is necessary for a mode change.
9. Verify guest/member checkout and three currencies. With separate approval, place one clearly labeled controlled production order and verify both inbox deliveries. Do not fulfill or record payment for an unpaid test order. Cancel the unpaid test order through Admin to release its reservation.
10. Preserve Render/Vercel deployment IDs and verification evidence.

Safe rollback: change CHECKOUT_PAYMENT_MODE back to online and deploy that config. Keep the new storefront's compatibility filter and additive database tables. Pending manual orders remain manageable through Admin even in online mode. Do not remove the manual provider registration, drop checkout data or roll back migrations while such orders exist. A full storefront rollback also requires reviewing the remaining regional manual-provider links first.

## Changed-file map

Backend:
- medusa-config.js: additive checkout module and deferred manual provider.
- src/modules/checkout/**: durable receipt/quote and notification records plus generated migrations.
- src/modules/pay-later/**: deferred/manual verification provider.
- src/lib/checkout-policy.ts, order-email-content.ts: validation, payment policy and escaped branded templates.
- src/workflows/pay-later-checkout.ts and hooks/**: authoritative quoting/completion.
- src/workflows/order-emails.ts, retry-order-email.ts, record-external-payment.ts: post-order email processing, authorized retries and manual payment recording.
- src/api/store/checkout-config/** and store/pay-later/**: checkout endpoints and capability-protected receipt.
- src/api/admin/pay-later/**, pay-later-guards.ts and middlewares.ts: authenticated Admin actions, rate limits, payment-mode and fulfillment enforcement.
- src/admin/widgets/pay-later-order.tsx: order detail payment/email controls.
- src/subscribers/pay-later-order-emails.ts, jobs/pay-later-order-emails.ts: asynchronous processing and durable recovery.
- Existing business-order subscriber skips only Pay Later orders to prevent duplicate business email.
- Existing SMTP provider adds safe diagnostics and deterministic IDs only for the new order emails.
- src/scripts/configure-pay-later-regions.ts: explicit, guarded release action; not executed in production.
- integration-tests/http/pay-later.spec.ts and tools/checkout-verify.cjs: isolated verification.

Storefront:
- checkout/page.tsx: policy-controlled new checkout, with legacy files retained.
- modules/checkout/components/single-page/**: contact/address, delivery, Pay Later, summary, notes and validation.
- lib/data/checkout.ts, lib/checkout-proxy.ts and app/api/checkout/**: private same-origin cart proxy and receipt cookie.
- checkout/received/page.tsx: private, noindex confirmation.
- lib/data/payment.ts: compatibility filter for the dormant provider in online mode.
- tests/pay-later*.cjs: targeted proxy, validation and production-browser tests.
- backend/pnpm-lock.yaml: package-manager correction for already-declared SMTP dependencies.
