const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require(process.env.TEST_TYPESCRIPT_PATH || "typescript")
const root = path.resolve(__dirname, "../src")
const plain = value => JSON.parse(JSON.stringify(value))
function load(file, dependencies = {}, env = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, process: { env },
    URL, URLSearchParams, Headers, AbortSignal,
    fetch: async url => ({ ok: true, json: async () => new URL(url).pathname === "/store/regions" ? { regions } : { products: [{ id: "published" }], count: 1 } }),
    crypto: { randomUUID: () => "synthetic-cache-id" },
    require: name => {
      if (!(name in dependencies)) {
        if (name === "server-only") return {}
        if (name === "react") return { cache: fn => fn }
        if (name === "./cookies") return { getCacheOptions: async () => ({}) }
        const resolved = name.startsWith("@lib/") ? "lib/" + name.slice(5) : name.startsWith(".") ? path.join(path.dirname(file), name) : null
        if (resolved) return load(resolved + (path.extname(resolved) ? "" : ".ts"), dependencies, env)
        throw new Error(`Unexpected import: ${name}`)
      }
      return dependencies[name]
    },
  })
  return module.exports
}
class Response {
  constructor(body, options = {}) { this.body = body; this.status = options.status || 200; this.cookies = { set() {} } }
  static next() { return new Response(null) }
  static redirect(url, status) { const response = new Response(null, { status }); response.location = String(url); return response }
}
const regions = [
  { id: "us_region", currency_code: "usd", countries: [{ iso_2: "us" }] },
  { id: "au_region", currency_code: "aud", countries: [{ iso_2: "au" }] },
  { id: "gb_region", currency_code: "gbp", countries: [{ iso_2: "gb" }] },
]
function middleware(env) {
  return load("middleware.ts", { "next/server": { NextResponse: Response } }, env).middleware
}
function request(pathname, geo = "us") {
  return { nextUrl: { pathname, origin: "https://www.koveatouch.com", search: "?keep=1", clone: () => new URL(`https://www.koveatouch.com${pathname}?keep=1`) },
    headers: { get: () => geo }, cookies: { get: () => undefined } }
}
for (const configured of [undefined, "us,au,in,de,dk,es"]) {
  const env = configured ? { NEXT_PUBLIC_SUPPORTED_COUNTRIES: configured } : {}
  test(`UK, US and Australia routes pass without redirects; country config=${configured || "default"}`, async () => {
    const run = middleware(env)
    for (const country of ["gb", "us", "au"]) for (const suffix of ["", "/store", "/blog", "/blog/synthetic-article", "/products/synthetic-product"]) {
      const result = await run(request(`/${country}${suffix}`))
      assert.equal(result.status, 200)
      assert.equal(result.location, undefined)
    }
    assert.equal((await run(request("/zz/blog"))).status, 308)
    assert.equal((await run(request("/api/testimonials"))).status, 200)
  })
  test(`/uk redirects permanently to the matching GB path; country config=${configured || "default"}`, async () => {
    const run = middleware(env)
    for (const geo of ["US", "AU", "GB"]) for (const suffix of ["", "/store", "/products/synthetic-product", "/categories/skin/serums", "/blog/synthetic-article"]) {
      for (const prefix of ["/uk", "/UK"]) {
        const result = await run(request(prefix + suffix, geo))
        assert.equal(result.status, 308)
        assert.equal(result.location, `https://www.koveatouch.com/gb${suffix}?keep=1`)
      }
    }
    // Only the exact prefix maps to GB; others still use US.
    assert.equal((await run(request("/de/store", "GB"))).location, "https://www.koveatouch.com/us/store?keep=1")
    assert.equal((await run(request("/ukraine/store"))).status, 404)
  })
  test(`Geo redirects preserve UK/US/Australia and query strings; country config=${configured || "default"}`, async () => {
    for (const country of ["gb", "us", "au"]) {
      const result = await middleware(env)(request("/", country.toUpperCase()))
      assert.equal(result.status, 307)
      assert.equal(result.location, `https://www.koveatouch.com/${country}?keep=1`)
    }
  })
  test(`Sitemap includes UK commerce and blog URLs while retaining US/Australia; country config=${configured || "default"}`, async () => {
    const calls = []
    const route = load("app/sitemap.ts", {
      "@lib/config": { sdk: { client: { fetch: async (url, options) => {
        calls.push({url, options})
        if (url === "/store/regions") return { regions }
        if (url === "/store/product-categories") return { product_categories: [{handle:"skin", is_active:true, is_internal:false}], count:1 }
        if (url === "/store/products") return { products: [{handle:"synthetic-product",status:"published"}], count:1 }
        throw new Error("Unexpected endpoint")
      } } } },
      "@lib/data/blog": { allPublishedBlogPosts: async () => [{ slug: "synthetic-article", updated_at: "2026-12-01T00:00:00Z" }] },
    }, env)
    const result = plain(await route.default())
    for (const country of ["gb", "us", "au"]) for (const suffix of ["", "/store", "/blog", "/blog/synthetic-article", "/products/synthetic-product", "/categories/skin"]) {
      assert.ok(result.some(item => item.url === `https://www.koveatouch.com/${country}${suffix}`))
    }
    assert.equal(new Set(result.map(item => item.url)).size, result.length)
    assert.ok(!result.some(item => item.url.includes("/in/")))
    assert.deepEqual(calls.filter(call => call.url === "/store/products").map(call => call.options.query.region_id), ["us_region", "au_region", "gb_region"])
  })
}
test("existing getRegion maps GB to GBP and preserves US/USD and AU/AUD", async () => {
  const route = load("lib/data/regions.ts", {
    "@lib/config": { sdk: { client: { fetch: async () => ({ regions }) } } },
    "@lib/util/medusa-error": { default: error => { throw error } },
    "./cookies": { getCacheOptions: async () => ({}) },
  })
  for (const [country, currency] of [["gb","gbp"],["us","usd"],["au","aud"]]) {
    assert.equal((await route.getRegion(country)).currency_code, currency)
  }
})
test("sitemap does not invent UK URLs when no GB region exists", async () => {
  const route = load("app/sitemap.ts", {
    "@lib/config": { sdk: { client: { fetch: async url => url === "/store/regions" ? { regions: regions.slice(0,2) } : url === "/store/products" ? {products:[], count:0} : {product_categories:[], count:0} } } },
    "@lib/data/blog": { allPublishedBlogPosts: async () => [] },
  })
  const result = await route.default()
  assert.ok(!result.some(item => item.url.includes("/gb")))
  assert.ok(result.some(item => item.url.endsWith("/us/blog")))
  assert.ok(result.some(item => item.url.endsWith("/au/blog")))
})
