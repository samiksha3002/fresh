// This test creates its own loopback-only PostgreSQL cluster and never loads the
// Medusa app config or .env files. It cannot use an existing DATABASE_URL.
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const http = require("node:http")
const crypto = require("node:crypto")
const assert = require("node:assert/strict")
const { execFileSync } = require("node:child_process")
const swc = require("@swc/core")

require.extensions[".ts"] = (mod, filename) => mod._compile(swc.transformSync(fs.readFileSync(filename, "utf8"), {
  jsc: { parser: { syntax: "typescript", decorators: true }, transform: { legacyDecorator: true, decoratorMetadata: true }, target: "es2021" },
  module: { type: "commonjs" },
}).code, filename)

const { MikroORM } = require("@medusajs/framework/mikro-orm/postgresql")
const { createMedusaContainer, moduleContainerLoaderFactory, toMikroOrmEntities, MedusaError } = require("@medusajs/framework/utils")
const { asValue } = require("@medusajs/framework/awilix")
const { validateAndTransformBody, validateAndTransformQuery, errorHandler } = require("@medusajs/framework/http")
const express = require("express")
const BlogPost = require("../src/modules/blog/models/blog-post.ts").default
const BlogDraftRequest = require("../src/modules/blog/models/blog-draft-request.ts").default
const BlogModuleService = require("../src/modules/blog/service.ts").default
const { Migration20261202012749 } = require("../src/modules/blog/migrations/Migration20261202012749.ts")
const { Migration20261202021125 } = require("../src/modules/blog/migrations/Migration20261202021125.ts")
const { authenticateN8nBlogDraft } = require("../src/api/integrations/n8n/blog-drafts/auth.ts")
const { CreateN8nBlogDraft, N8nBlogDraftQuery } = require("../src/api/integrations/n8n/blog-drafts/validators.ts")
const { POST } = require("../src/api/integrations/n8n/blog-drafts/route.ts")

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kovea-n8n-blog-pg-"))
const dataDir = path.join(temp, "data")
const passwordFile = path.join(temp, "password")
const password = crypto.randomBytes(32).toString("hex")
const token = crypto.randomBytes(32).toString("hex")
const previousToken = process.env.N8N_BLOG_DRAFT_TOKEN
const logs = [], results = []
let started = false, orm, server
let bin = process.env.BLOG_TEST_PG_BIN
if (!bin) bin = process.platform === "win32" ? "C:/Program Files/PostgreSQL/18/bin" : execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim()
const executable = name => path.join(bin, name + (process.platform === "win32" ? ".exe" : ""))
// Windows postmaster children may retain inherited pipe handles after pg_ctl
// exits. The server writes its own log; do not pipe pg_ctl's stdio to Node.
const runPg = (name, args) => execFileSync(executable(name), args, { encoding: "utf8", windowsHide: true, stdio: name === "pg_ctl" ? "ignore" : ["ignore", "pipe", "pipe"] })
const body = slug => ({ title: "Skin care", slug, content: "# A thoughtful ritual", author: "Kovea Editorial" })
async function freePort() { const socket = http.createServer(); await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve)); const port = socket.address().port; await new Promise(resolve => socket.close(resolve)); return port }

async function main() {
  fs.writeFileSync(passwordFile, password, { mode: 0o600 })
  runPg("initdb", ["-D", dataDir, "-U", "blog_test", "--auth=scram-sha-256", "--pwfile=" + passwordFile, "--encoding=UTF8", "--no-locale"])
  fs.unlinkSync(passwordFile)
  const port = await freePort()
  runPg("pg_ctl", ["-D", dataDir, "-l", path.join(temp, "postgres.log"), "-o", `-h 127.0.0.1 -p ${port} -F -c max_connections=30`, "-w", "start"])
  started = true
  console.log("Started isolated loopback PostgreSQL cluster")
  const entities = toMikroOrmEntities([BlogPost, BlogDraftRequest])
  orm = await MikroORM.init({ entities, clientUrl: `postgresql://blog_test:${password}@127.0.0.1:${port}/postgres`, connect: true, ensureDatabase: false,
    metadataCache: { enabled: false }, discovery: { disableDynamicFileAccess: true }, implicitTransactions: false, autoJoinRefsForFilters: false, debug: false,
  })
  for (const Migration of [Migration20261202012749, Migration20261202021125]) {
    const migration = new Migration(orm.em.getDriver(), orm.config)
    await migration.up()
    for (const sql of migration.getQueries()) await orm.em.getConnection().execute(sql)
  }
  const container = createMedusaContainer()
  const logger = Object.fromEntries(["info", "warn", "error", "debug", "log"].map(method => [method, (...args) => logs.push(args.map(value => String(value)).join(" "))]))
  container.register({ manager: asValue(orm.em), logger: asValue(logger) })
  await moduleContainerLoaderFactory({ moduleModels: Object.fromEntries(entities.map(entity => [entity.name, entity])), moduleServices: {} })({ container, options: {}, logger })
  const service = new BlogModuleService(container.cradle)
  console.log("Applied pending migrations locally and loaded the real blog module")
  container.register({ blog: asValue(service) })
  const app = express()
  app.use((req, _res, next) => { req.scope = container; next() })
  app.post("/integrations/n8n/blog-drafts", authenticateN8nBlogDraft, express.json({ limit: "1mb" }),
    validateAndTransformQuery(N8nBlogDraftQuery, {}), validateAndTransformBody(CreateN8nBlogDraft),
    (req, res, next) => POST(req, res).catch(next))
  app.use(errorHandler())
  server = http.createServer(app)
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  const send = async (key, payload, authorization = `Bearer ${token}`, query = "") => {
    const response = await fetch(origin + "/integrations/n8n/blog-drafts" + query, { method: "POST", headers: {
      "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}), ...(key ? { "Idempotency-Key": key } : {}),
    }, body: JSON.stringify(payload) })
    const result = { status: response.status, body: await response.json() }
    assert.ok(!JSON.stringify(result).includes(token))
    return result
  }
  const counts = async () => {
    const [, posts] = await service.listAndCountBlogPosts({}, { withDeleted: true })
    const [, receipts] = await service.listAndCountBlogDraftRequests({}, { withDeleted: true })
    return { posts, receipts }
  }
  delete process.env.N8N_BLOG_DRAFT_TOKEN
  assert.equal((await send("event-missing-config", body("missing-config"))).status, 401)
  process.env.N8N_BLOG_DRAFT_TOKEN = token
  assert.equal((await send("event-no-auth", body("no-auth"), "")).status, 401)
  assert.equal((await send("event-wrong-auth", body("wrong-auth"), "Bearer invalid")).status, 401)
  assert.deepEqual(await counts(), { posts: 0, receipts: 0 })
  results.push("Missing configuration and missing/invalid tokens fail closed without writes")
  for (const status of ["published", "draft", "archived"]) assert.equal((await send("event-forbidden-status", { ...body("forbidden"), status })).status, 400)
  assert.equal((await send("event-query-status", body("forbidden"), undefined, "?status=published")).status, 400)
  assert.equal((await send("event-invalid-slug", body("Bad Slug"))).status, 400)
  assert.equal((await send(undefined, body("missing-key"))).status, 400)
  assert.deepEqual(await counts(), { posts: 0, receipts: 0 })
  results.push("Body/query status overrides, invalid content and missing keys are rejected")
  const first = await send("event-sequential", body("sequential"))
  assert.equal(first.status, 201)
  assert.equal(first.body.status, "draft")
  assert.equal(first.body.replayed, false)
  assert.equal(first.body.admin_edit_url, `/app/blog-posts/${first.body.id}`)
  const retry = await send("event-sequential", { ...body("sequential"), tags: [], excerpt: null })
  assert.equal(retry.status, 200)
  assert.equal(retry.body.id, first.body.id)
  assert.equal(retry.body.replayed, true)
  assert.deepEqual(await counts(), { posts: 1, receipts: 1 })
  const post = await service.retrieveBlogPost(first.body.id)
  assert.equal(post.published_at, null)
  assert.equal((await send("event-sequential", { ...body("sequential"), title: "Changed" })).status, 409)
  assert.equal((await send("event-different-key", body("sequential"))).status, 409)
  assert.deepEqual(await counts(), { posts: 1, receipts: 1 })
  results.push("Sequential retries return one draft; changed payloads and occupied slugs conflict without overwrites")
  await service.updateBlogPosts({ id: first.body.id, slug: "editor-changed", title: "Editor changes", status: "published", published_at: new Date() })
  const afterEdit = await send("event-sequential", body("sequential"))
  assert.equal(afterEdit.body.id, first.body.id)
  assert.equal(afterEdit.body.slug, "editor-changed")
  assert.equal(afterEdit.body.status, "published")
  assert.equal((await service.retrieveBlogPost(first.body.id)).title, "Editor changes")
  const beforeRace = await counts()
  const simultaneous = await Promise.all(Array.from({ length: 12 }, () => send("event-concurrent", body("concurrent"))))
  assert.equal(simultaneous.filter(result => result.status === 201).length, 1)
  assert.ok(simultaneous.every(result => [200, 201].includes(result.status)))
  assert.equal(new Set(simultaneous.map(result => result.body.id)).size, 1)
  assert.deepEqual(await counts(), { posts: beforeRace.posts + 1, receipts: beforeRace.receipts + 1 })
  const beforeMismatch = await counts()
  const mismatched = await Promise.all([send("event-race-mismatch", body("race-one")), send("event-race-mismatch", body("race-two"))])
  assert.deepEqual(mismatched.map(result => result.status).sort(), [201, 409])
  assert.deepEqual(await counts(), { posts: beforeMismatch.posts + 1, receipts: beforeMismatch.receipts + 1 })
  results.push("Concurrent identical and changed-payload requests are serialized by the real unique constraint")
  const originalCreate = service.createBlogPosts
  const beforeFailure = await counts()
  service.createBlogPosts = async function (...args) { if (args[0].slug === "injected-failure") throw new MedusaError(MedusaError.Types.UNEXPECTED_STATE, "Injected failure"); return originalCreate.apply(this, args) }
  assert.equal((await send("event-rollback", body("injected-failure"))).status, 500)
  assert.deepEqual(await counts(), beforeFailure)
  service.createBlogPosts = originalCreate
  assert.equal((await send("event-rollback", body("injected-failure"))).status, 201)
  results.push("A failure between inserts rolls back the receipt and allows a safe retry")
  await service.softDeleteBlogPosts(first.body.id)
  const beforeDeletedRetry = await counts()
  assert.equal((await send("event-sequential", body("sequential"))).status, 409)
  assert.deepEqual(await counts(), beforeDeletedRetry)
  const receipt = (await service.listBlogDraftRequests({ blog_post_id: first.body.id }))[0]
  await service.softDeleteBlogDraftRequests(receipt.id)
  await assert.rejects(service.createBlogDraftRequests({ key_hash: receipt.key_hash, request_hash: receipt.request_hash, blog_post_id: "unused" }))
  assert.equal((await send("event-sequential", body("sequential"))).status, 409)
  const [index] = await orm.em.getConnection().execute("select indexdef from pg_indexes where indexname = 'IDX_blog_draft_request_key_hash_unique'")
  assert.ok(!index.indexdef.includes("WHERE"))
  assert.deepEqual(await counts(), beforeDeletedRetry)
  results.push("Deleted articles/receipts retain permanent key reservations and are never recreated")
  assert.ok(!logs.join("\n").includes(token))
  assert.ok(!logs.join("\n").includes(password))
  results.push("HTTP responses and captured framework logs never contain authentication secrets")
  console.log(results.map(result => `PASS ${result}`).join("\n"))
}

main().catch(error => {
  // Test-only PostgreSQL/token credentials must not be printed even on failure.
  console.error(String(error.stack || error).replaceAll(password, "[redacted]").replaceAll(token, "[redacted]"))
  process.exitCode = 1
}).finally(async () => {
  if (previousToken === undefined) delete process.env.N8N_BLOG_DRAFT_TOKEN
  else process.env.N8N_BLOG_DRAFT_TOKEN = previousToken
  if (server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
  if (orm) await orm.close(true)
  if (started) runPg("pg_ctl", ["-D", dataDir, "-m", "fast", "-w", "stop"])
})
