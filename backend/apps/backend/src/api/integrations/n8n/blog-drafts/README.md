# n8n blog draft creation

`POST /integrations/n8n/blog-drafts` creates an article for review in Medusa Admin.
It uses the existing blog validation and creation workflow. It cannot update,
archive, unpublish or publish an article, and does not grant admin API access.

## Configuration

Set `N8N_BLOG_DRAFT_TOKEN` in the backend deployment secret manager and store the
same value in an n8n **Header Auth credential**. Use at least 32 random bytes
(for example, a 64-character hexadecimal secret). The configured token must be
32–4096 printable ASCII characters with no whitespace. Do not put it in a URL,
workflow JSON, article body, source control or logs. The committed `.env.template`
contains only an empty placeholder; no actual environment file is changed.

Unset, empty, too-short or malformed configuration rejects every request with
401. Missing, invalid, malformed or duplicate Authorization headers also return
the same generic 401 response. Comparison uses equal-sized SHA-256 digests and
`timingSafeEqual`. Authentication secrets are never passed to the workflow,
written to idempotency records, included in responses, or logged by this code.

Before enabling this endpoint, apply the new **pending** blog migration in an
explicitly selected development/staging database:
`Migration20261202021125.ts`. It adds `blog_draft_request`; the existing initial
blog migration must already be applied. No production migration was run as part
of implementation. No changes to the public article schema are needed.

## n8n HTTP Request node

- Method: `POST`
- URL: your Medusa backend origin plus `/integrations/n8n/blog-drafts`
- Authentication: Generic Credential Type → Header Auth
- Credential header name: `Authorization`
- Credential header value: `Bearer <the stored dedicated secret>`
- Send header: `Content-Type: application/json`
- Send header: `Idempotency-Key: kovea-blog:{{$json.source_id}}`
- Send body: JSON using the format below.

Use HTTPS outside loopback development. Choose a stable upstream event/article
identifier for `source_id` and keep both the key and body unchanged on retries.
Do not derive the key from a random value or a new execution ID on every rerun.
The key must be 8–200 characters: letters, digits, dots, underscores, colons or
hyphens, beginning with a letter or digit. The header is required and duplicates
are rejected. The authentication token is separate from this non-secret key.

```http
POST /integrations/n8n/blog-drafts
Authorization: Bearer <stored credential>
Idempotency-Key: kovea-blog:source-article-123
Content-Type: application/json
```

```json
{
  "title": "A thoughtful daily skincare ritual",
  "slug": "thoughtful-daily-skincare-ritual",
  "excerpt": "A closer look at everyday care.",
  "content": "## Your daily ritual\n\nStart with consistent, considered care.\n\n[Explore our cleanser](/products/gentle-cleanser).",
  "cover_image_url": "https://your-image-host.example/ritual.jpg",
  "cover_image_alt": "Daily skincare essentials",
  "author": "Kovea Editorial",
  "category": "Routines",
  "tags": ["skincare", "daily care"],
  "seo_title": "A daily skincare ritual | Kovea Touch",
  "meta_description": "Explore a thoughtful approach to everyday skincare."
}
```

Required fields: `title`, `slug`, `content`, `author`. All other illustrated fields
are optional. Optional text/image fields accept null; omitted tags default to an
empty array. Existing blog field limits and HTTP/HTTPS cover URL validation apply.
The JSON body is limited to 1 MB and Markdown content to 500,000 characters.

Do **not** send `status` (even `"draft"`), `published_at`, `id`, `action`, `publish`,
creation/update timestamps, integration internals or any unknown field. These
return 400. Query parameters are also rejected, including status overrides.

## Responses

New article: **201**. Same key with the same validated payload: **200**.

```json
{
  "id": "blog_example",
  "slug": "thoughtful-daily-skincare-ritual",
  "status": "draft",
  "admin_edit_url": "/app/blog-posts/blog_example",
  "replayed": false
}
```

`admin_edit_url` is relative to the Medusa Admin origin, avoiding untrusted Host
headers. An administrator must sign in normally to review, edit or publish.
No article body, token or receipt hashes are returned. Responses are not cached.

On replay, `replayed` is true and the response reports the original article's
**current** ID, slug and status. If an administrator has edited or published the
article, replay never changes it or returns it to draft. This endpoint creates
only drafts; a replay is a read of the previously created article's metadata.

| HTTP | Meaning |
| --- | --- |
| 201 | A new draft and its idempotency receipt committed together |
| 200 | Successful replay of an existing request; nothing was overwritten |
| 400 | Invalid body/query/key, including any status or publishing override |
| 401 | Missing/invalid dedicated authentication, or integration not configured |
| 409 | Key used with different content, occupied slug, or original article/receipt deleted or unavailable |
| 413 | JSON body exceeds 1 MB |
| 5xx | Request failed; retry the same key and body after recovery |

Medusa's standard error handler may use a generic conflict message for 409.
Do not blindly change the payload or key and retry a 400/409; review the source
event and existing article. For a deliberately new article, use a new stable key
and a unique slug. Rotating the auth token does not change idempotency history.

## Idempotency guarantees

The database enforces a unique SHA-256 hash of `Idempotency-Key` in a separate
receipt table. The index is **not** limited to non-deleted rows (`where: null` in
Medusa DML). Keys remain reserved after soft deletion; receipts have no expiry.
Only key and canonical validated-payload hashes plus the article ID are stored.
JSON property ordering, trimmed field whitespace, omitted/null optional metadata
and omitted/empty tags normalize consistently. Changed content or tag ordering
under the same key conflicts rather than overwriting the original.

Receipt reservation and article creation use the same module transaction. A
failure rolls back both. Concurrent requests across workers race on the database
constraint; the winner commits one article, and identical losers return its
metadata after their transaction rolls back. Slug uniqueness also protects
existing live articles, including articles created manually or with another key.

## Tests

From the backend workspace root:

```powershell
$env:TEST_TYPE='unit'
corepack pnpm --filter @dtc/backend exec jest --runInBand blog
corepack pnpm --filter @dtc/backend run test:n8n:postgres
```

The PostgreSQL test creates, migrates and shuts down its own temporary cluster
bound to `127.0.0.1` with random test-only credentials. It ignores application
database URLs and never loads application config or `.env` files. It exercises
the real auth/validation middleware, handler, workflow, Medusa service,
transactions and database uniqueness through local HTTP. It covers concurrent
retries, payload conflicts, occupied slugs, rollback, editor changes and deletion.

PostgreSQL binaries must be installed. On Windows the default binary directory is
`C:/Program Files/PostgreSQL/18/bin`; elsewhere the test uses `pg_config --bindir`.
Set `BLOG_TEST_PG_BIN` to a different **binary directory** when necessary. No test
option accepts an existing database URL. Temporary data is retained in the OS
temporary directory after shutdown for inspection.
