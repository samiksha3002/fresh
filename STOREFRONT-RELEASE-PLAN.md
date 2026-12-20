# Storefront editorial release — 20 December 2026

## Scope and target

Frontend only: full-width three-column desktop/two-column mobile category and store grids, sorting above the grid, expanded homepage editorial sections, four-column Hair Care with product galleries and regional cart controls, and verified catalog brands linking to filtered store listings.

Target: Vercel team `kovea`, project `fresh` (`prj_r1vIAcX2jLLV6l01pagYFUBBl7w0`), root `backend/apps/storefront`, public domain `www.koveatouch.com`. Stage using production environment variables and `--skip-domain`; promote the same tested build only after consolidated approval for this release.

No backend deployment, migration, catalog upload, price, inventory or payment configuration change is required. The existing hero, reviews, insights and continuous related-product implementations are retained. Generated product insights remain separate from genuine reviews.

## Rollback and preservation

Source baseline: `7e1603e56a5007aee057cf57fa67d8c7cd8c8c88`, whose storefront tree matches the live reviews/related-products release. Current public frontend: `dpl_9QhYptBZ1doxwPjystkdKmiH5zHr` / `fresh-324dg7xts-kovea.vercel.app`.

Backups: `C:/Users/hp/kovea-storefront-refresh-backup-20261220` contains the complete repository bundle, pending tracked patch, original status, untracked-file copies and release target. Evidence: `C:/Users/hp/kovea-storefront-refresh-evidence`. Implementation uses an isolated Git worktree. Original pending files must be preserved or three-way merged during final synchronization, with conflict copies retained.

If a critical production check fails, immediately roll back the frontend to `dpl_9QhYptBZ1doxwPjystkdKmiH5zHr` and verify the restored domain. Do not alter the backend or restore the database for a frontend-only rollback.

## Required checks before promotion

- TypeScript validation, existing regression suite, new catalog/filter/gallery/cart-control tests and successful production builds.
- Hosted staged browser checks for US, GB and AU on desktop and mobile: grid columns, sorting, correct links, Hair Care sizes/prices/stock/cart feedback, mobile horizontal browsing, all verified brands, hover pause, reduced motion, populated editorial sections and no horizontal page overflow.
- Preserve product SEO/canonicals, regional currencies, reviews/insights, continuous related products, cart/checkout and existing payment-provider configuration. Do not create orders or submit real payments.
- Review exact deployment, source commit, rollback target and pending-file snapshot before requesting one consolidated promotion approval.

## After promotion

Verify the public domain owns the approved deployment. Repeat responsive market checks, verify the existing product review and related-product features, compare pricing/inventory/payment/SEO baselines, and clean temporary QA cart items if created. Synchronize GitHub main and original `C:/Users/hp/fresh` with the released commit while preserving pending work. Record results and any test limitations in one consolidated final report.
