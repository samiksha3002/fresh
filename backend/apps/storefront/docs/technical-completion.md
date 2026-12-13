# Technical completion

Baseline: `0ffda29e4011ac1aa08bcdd1393be438fef4000e`.
Branch: `feature/kovea-technical-completion`, isolated from existing uncommitted catalog work.

## Changes

- Hero uses committed responsive WebP derivatives (quality 85), preserving the original images as browser fallbacks, object positioning, comparison slider, CTAs and carousel. Initial images load eagerly with high priority; subsequent slides load lazily. Each width descriptor matches the actual file width, with no upscaling.
- Regenerate images with `node scripts/generate-hero-images.cjs`, using Sharp already installed with Next. No package or configuration changes are required.
- Shared Organization identity uses the existing store name, canonical origin and public logo. Product and article pages emit ordered regional BreadcrumbList data with escaped JSON.
- BlogPosting publisher references the shared organization. Known editorial bylines are Organizations; individual bylines retain Person identity. The published article at https://www.koveatouch.com/us/blog/morning-vs-evening-skincare-routine confirmed the exact byline "Kovea Touch Editorial Team" on 2026-12-13.
- Existing catalog SKU and verified-brand handling is retained. Manufacturer and MPN are emitted only from nonempty metadata fields with their corresponding `manufacturer_verified` / `mpn_verified` flags set to boolean `true`. Titles, store identity, tags and internal IDs are never used to infer identifiers.

## Verification

Logs and reproducible local harnesses are in `C:/Users/hp/kovea-technical-checks`.

- Final full regression suite: 187 passed; focused final route/schema checks: 35 passed; technical tests: 4 passed.
- TypeScript: `pnpm exec tsc --noEmit` passed. Full Next production builds also check types.
- Production blog integration: passed production build, regional metadata, pagination, sitemap, draft/unpublish handling, outages and credential isolation.
- Before/after production builds use identical GET-only loopback catalog fixtures, without copying environment files or using live customer/cart state.
- Rendered production Organization and product BreadcrumbList/SKU checks passed across US, GB and AU; article schemas also passed the production blog integration suite.
- Hero controls passed on baseline and feature at desktop, mobile and retina sizes: keyboard, pointer drag, slide navigation, autoplay and regional links.
- Visible-viewport screenshot comparison passed for both slides at all three sizes. Mean absolute RGB channel differences ranged from 0.53 to 1.20 on a 0?255 scale. The beyond-viewport screenshot harness produced inconsistent responsive captures; viewport-only screenshots and independent computed layout checks resolved that measurement issue without application changes.
- Existing Tailwind ambiguity warnings are unchanged.

## Limits

The configured public catalog API was unreachable from this environment. No new live brand/manufacturer/MPN values could be independently verified or populated. Verified metadata gates remain closed for missing/unverified data. No backend, dependency, lockfile or deployment changes were made.

Performance results below are local laboratory measurements, not field Core Web Vitals or Lighthouse scores.

## Mobile performance

Three alternating cold-cache runs per build, Chrome headless at 390x844 / DPR1, 4x CPU throttling, 1.6 Mbps download / 750 Kbps upload, 150 ms latency, 30-second observation, identical loopback catalog. Carousel and popup behavior remain unchanged during performance checks.

| Metric | Baseline | Feature |
| --- | ---: | ---: |
| Median homepage LCP | 23,712 ms | 1,316 ms |
| Median image bytes transferred in observation window | 5,401,413 | 2,297,109 |
| Initial hero pair at tested mobile width (asset bytes) | 2,628,334 | 61,912 |

LCP reduction: 94.5%. Initial hero asset reduction: 97.6%. The production CSS SHA-256 is identical on both builds: `713633aa7292931fc71737d3908c3b39598ae904145e5b919dd7c27fbdda628e`.

The full measurement conditions and summary are in `technical-completion-mobile.json`; raw measurements and screenshots remain in the external checks directory above.
