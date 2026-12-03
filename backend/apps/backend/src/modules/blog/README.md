# Blog Phase 1

The draft-only automation endpoint is documented in
[`POST /integrations/n8n/blog-drafts`](../../api/integrations/n8n/blog-drafts/README.md).
Its private `blog_draft_request` model stores durable idempotency receipts in the
same module, separate from public article DTOs.

The `blog` module stores Markdown articles. Medusa supplies `created_at`,
`updated_at`, and `deleted_at`; the workflow manages `published_at`.
Author and category are plain text and tags are a string array.

## API

All admin routes require Medusa admin authentication (user session, user bearer
JWT, or secret API key). Public store routes use the existing Medusa Store API
publishable key convention and require no customer login.

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/admin/blog-posts` | List all statuses; optional `q`, `status`, `limit`, `offset` |
| POST | `/admin/blog-posts` | Create an article, defaulting to draft |
| GET | `/admin/blog-posts/:id` | Retrieve an article in any status |
| POST | `/admin/blog-posts/:id` | Partially update an article |
| DELETE | `/admin/blog-posts/:id` | Soft delete an article |
| POST | `/admin/blog-posts/:id/publish` | Publish an article |
| POST | `/admin/blog-posts/:id/unpublish` | Return an article to draft |
| GET | `/store/blog-posts` | Paginated published articles only |
| GET | `/store/blog-posts/:slug` | Published article or 404 |

Creation requires `title`, `slug`, `content`, and `author`. Optional fields are
`excerpt`, `cover_image_url`, `cover_image_alt`, `category`, `tags`, `seo_title`,
`meta_description`, and `status`. Optional text/image metadata accepts null.
Slugs use lowercase letters, digits and single hyphens. Cover URLs must use HTTP
or HTTPS. Unknown body fields and empty updates are rejected. Publish/unpublish
requests send an empty JSON object (`{}`). List defaults are `limit=20` and
`offset=0`, with a maximum limit of 100. Public list queries cannot override
status, include deleted records, or expand arbitrary fields.

Publishing through either CRUD or the publish action sets `published_at` if
absent. Repeated publishing and edits preserve it. Drafting or archiving clears
it; publishing again records a new publication time. Archive using an update
with `{"status":"archived"}`. This phase has no approval workflow.

The unique slug index applies to non-deleted articles across all statuses.
Duplicates return 409; a slug can be reused after soft deletion. Missing IDs
and unpublished public slugs return 404. Public responses contain raw Markdown;
any future renderer must handle Markdown safely.

## Migration and checks

The initial migration and MikroORM snapshot were generated from DML metadata
offline, without loading application environment variables or connecting to a
database. The migration is pending and has not been applied. Apply it only in an
explicitly selected development/staging database before exercising these APIs.

Focused unit suites cover validation, authentication, route delegation and
published-only selectors, lifecycle timestamps, slug collision mapping, and
offline schema/snapshot consistency. Run from `apps/backend` in PowerShell:

```powershell
$env:TEST_TYPE='unit'
npm exec -- jest --runInBand blog
npm exec -- tsc --noEmit --incremental false
```

No storefront UI, n8n integration, scheduled publication, or admin UI is included.
