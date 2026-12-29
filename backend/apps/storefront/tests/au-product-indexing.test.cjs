const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { NextRequest } = require("next/server")
const { webcrypto } = require("node:crypto")
const root = path.resolve(__dirname, "../src")
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const compiled = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  vm.runInNewContext(compiled, {
    module, exports: module.exports, process: { env: {} }, console,
    URLSearchParams, Headers, AbortSignal, crypto: webcrypto,
    require: name => mocks[name] ?? require(name), ...globals,
  })
  return module.exports
}
const regions = ["us", "gb", "au"].map(country => ({ id: country + "-current", countries: [{ iso_2: country }] }))
const guestPages = load("lib/util/guest-pages.ts", {
  "./canonical-url": load("lib/util/canonical-url.ts", {}, { URL }),
})
// A shopper with a cart is rendered live, so the publication check runs.
function gate(reply, cookie = "_medusa_cart_id=cart_1") {
  const calls = []
  const { middleware } = load("middleware.ts", { "@lib/util/catalog-read": load("lib/util/catalog-read.ts", {}, { setTimeout: run => setImmediate(run) }), "@lib/util/guest-pages": guestPages }, { fetch: async (url, options) => {
    calls.push({ url: new URL(url), options })
    const value = await reply(new URL(url))
    return value instanceof Response ? value : Response.json(value)
  } })
  return { calls, get: (path, headers) => middleware(new NextRequest("https://www.koveatouch.com" + path, { headers: { cookie, ...headers } })) }
}
for (const country of ["us", "gb", "au"]) {
  test(`${country}: URL region wins over visitor location and keeps regional lookup`, async () => {
    const g = gate(url => url.pathname === "/store/regions" ? { regions } : { products: [{ id: "published" }], count: 1 })
    const r = await g.get(`/${country}/products/cleanser`, { "x-vercel-ip-country": "IN" })
    assert.equal(r.headers.get("x-middleware-next"), "1")
    assert.equal(g.calls[1].url.searchParams.get("region_id"), country + "-current")
    assert.ok(g.calls.every(call => call.options.cache === "no-store"))
    assert.ok(g.calls.every(call => !call.options.headers.authorization))
  })
  test(`${country}: missing and draft products are actual HTTP 404/noindex`, async () => {
    const g = gate(url => url.pathname === "/store/regions" ? { regions } : { products: [], count: 0 })
    const r = await g.get(`/${country}/products/draft-or-missing`)
    assert.equal(r.status, 404)
    assert.equal(r.headers.get("x-robots-tag"), "noindex")
  })
}
test("unsupported prefixes and visitor locations fall back to US, preserving path/query", async () => {
  const g = gate(() => { throw Error("redirects must not call API") })
  for (const prefix of ["in", "de", "dk", "es", "zz"]) {
    const r = await g.get(`/${prefix}/products/cleanser?v_id=blue&utm_source=test`)
    assert.equal(r.status, 308)
    assert.equal(new URL(r.headers.get("location")).pathname, "/us/products/cleanser")
    assert.equal(new URL(r.headers.get("location")).search, "?v_id=blue&utm_source=test")
  }
  for (const path of ["/", "/store", "/products/cleanser"]) for (const visitor of ["US", "GB", "AU", "IN", ""]) {
    assert.equal((await g.get(path, { "x-vercel-ip-country": visitor })).status, 307)
  }
  for (const visitor of ["IN", "DE", ""]) {
    const r = await g.get("/products/cleanser", { "x-vercel-ip-country": visitor })
    assert.equal(new URL(r.headers.get("location")).pathname, "/us/products/cleanser")
  }
  for (const visitor of ["US", "GB", "AU"]) {
    const r = await g.get("/products/cleanser", { "x-vercel-ip-country": visitor })
    assert.equal(new URL(r.headers.get("location")).pathname, `/${visitor.toLowerCase()}/products/cleanser`)
  }
})
test("backend errors, malformed responses and absent configured region are 503, never 404", async () => {
  for (const reply of [
    () => { throw Error("PRIVATE network failure") },
    () => new Response("PRIVATE auth error", { status: 401 }),
    () => new Response("PRIVATE server error", { status: 500 }),
    () => ({ regions: [] }),
    () => ({ regions: null }),
    url => url.pathname === "/store/regions" ? { regions } : { products: null, count: 0 },
    url => url.pathname === "/store/regions" ? { regions } : { products: [], count: 1 },
  ]) {
    const r = await gate(reply).get("/au/products/cleanser")
    assert.equal(r.status, 503)
    assert.equal(r.headers.get("retry-after"), "60")
    assert.equal(r.headers.get("x-robots-tag"), null)
    assert.ok(!(await r.text()).includes("PRIVATE"))
  }
})
test("region changes are observed without restarting; errors propagate instead of null", async () => {
  let id = "au-old"
  let failed = false
  const calls = []
  const r = load("lib/data/regions.ts", {
    "@lib/config": { sdk: { client: { fetch: async (_url, options) => {
      calls.push(options)
      if (failed) throw Error("backend down")
      return { regions: [{ id, countries: [{}, { iso_2: "au" }] }] }
    } } } },
    "@lib/util/medusa-error": { default: error => { throw error } },
    "./cookies": { getCacheOptions: async () => ({}) },
  })
  assert.equal((await r.getRegion("au")).id, "au-old")
  id = "au-current"
  assert.equal((await r.getRegion("AU")).id, "au-current")
  assert.equal(await r.getRegion("zz"), null)
  failed = true
  await assert.rejects(r.getRegion("au"), /backend down/)
  assert.ok(calls.every(call => call.next.revalidate <= 60 && call.next.tags.includes("regions")))
})
test("a replaced region is re-read before a product is reported missing", async () => {
  let id = "au-old"
  const g = gate(url => url.pathname === "/store/regions"
    ? { regions: [{ id, countries: [{ iso_2: "au" }] }] }
    : url.searchParams.get("region_id") === id ? { products: [{ id: "p" }], count: 1 } : { products: [], count: 0 })
  assert.equal((await g.get("/au/products/cleanser")).headers.get("x-middleware-next"), "1")
  id = "au-current"
  assert.equal((await g.get("/au/products/cleanser")).headers.get("x-middleware-next"), "1")
})
test("transactional and static paths retain routing and avoid catalog preflight", async () => {
  const g = gate(() => { throw Error("unexpected API request") })
  for (const path of ["/robots.txt", "/sitemap.xml", "/api/test", "/us/account", "/au/cart", "/gb/checkout"]) {
    assert.equal((await g.get(path)).headers.get("x-middleware-next"), "1")
  }
  assert.equal(g.calls.length, 0)
})

test("product handle lookup uses current region, fresh reads, and preserves AUD prices", async () => {
  const requests = []
  let failure = false
  let malformed = false
  const aud = { id: "p", handle: "cleanser", status: "published", variants: [{ calculated_price: { calculated_amount: 21.13, currency_code: "aud" } }] }
  const products = load("lib/data/products.ts", {
    "@lib/config": { sdk: { client: { fetch: async (url, options) => {
      requests.push({ url, options })
      if (failure) throw Error("backend unavailable")
      return malformed ? { products: null } : { products: [aud], count: 1 }
    } } } },
    "@lib/util/sort-products": { sortProducts: rows => rows },
    "./cookies": { getAuthHeaders: async () => ({}), getCacheOptions: async () => ({}) },
    "./regions": { getRegion: async () => ({ id: "au-current" }), retrieveRegion: async () => ({ id: "au-current" }) },
  })
  const result = await products.listProducts({ countryCode: "au", queryParams: { handle: "cleanser", region_id: "stale-region" } })
  assert.equal(result.response.products[0].variants[0].calculated_price.currency_code, "aud")
  assert.equal(result.response.products[0].variants[0].calculated_price.calculated_amount, 21.13)
  assert.equal(requests[0].options.query.region_id, "au-current")
  assert.equal(requests[0].options.cache, "no-store")
  assert.equal(requests[0].options.next, undefined)
  failure = true
  await assert.rejects(products.listProducts({ countryCode: "au", queryParams: { handle: "cleanser" } }), /backend unavailable/)
  failure = false
  malformed = true
  await assert.rejects(products.listProducts({ countryCode: "au", queryParams: { handle: "cleanser" } }), /Invalid Store API/)
})

test("Next dynamic-render control flow survives region reads unchanged", async () => {
  const bailout = Object.assign(new Error("Dynamic server usage"), { digest: "DYNAMIC_SERVER_USAGE" })
  const r = load("lib/data/regions.ts", {
    "@lib/config": { sdk: { client: { fetch: async () => { throw bailout } } } },
    "@lib/util/medusa-error": { default: () => { throw Error("Framework signal incorrectly wrapped") } },
    "./cookies": { getCacheOptions: async () => ({}) },
  })
  await assert.rejects(r.listRegions(), error => error === bailout)
  await assert.rejects(r.getRegion("au"), error => error === bailout)
})
