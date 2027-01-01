const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const { createRequire } = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const root = path.resolve(__dirname, "../src")
const routeRoot = "app/[countryCode]/(main)/blog/"
const normal = value => JSON.parse(JSON.stringify(value))
const article = (changes = {}) => ({
  id: "blog_1", title: "Thoughtful skin care", slug: "thoughtful-skin-care", excerpt: "A considered daily ritual.",
  content: "## Your routine\n\nDiscover [our cleanser](/products/gentle-cleanser).", author: "Kovea Editorial",
  cover_image_url: "https://example.com/cover.jpg", cover_image_alt: "A daily skincare ritual", category: "Routines", tags: ["skin", "care"],
  seo_title: "A thoughtful ritual | Kovea Touch", meta_description: "A guide to thoughtful daily care.", status: "published",
  created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-02T00:00:00.000Z", published_at: "2026-12-02T00:00:00.000Z", ...changes,
})

function fixture({ fetcher, products, overrides = {} } = {}) {
  const calls = [], productCalls = [], cache = new Map()
  const dependencies = {
    "server-only": {},
    "@lib/config": { sdk: { client: { fetch: async (url, options) => {
      calls.push({ url, options })
      return fetcher ? fetcher(url, options) : url === "/store/regions" ? { regions: [{ id: "region", countries: [{ iso_2: "us" }, { iso_2: "gb" }, { iso_2: "au" }] }] } : url === "/store/blog-posts" ? { blog_posts: [article()], count: 1 } : { blog_post: article() }
    } } } },
    "@lib/data/products": { listProducts: async input => { productCalls.push(input); if (products instanceof Error) throw products; return { response: { products: products || [] } } } },
    "next/navigation": { notFound: () => { throw Error("NEXT_NOT_FOUND") }, useParams: () => ({ countryCode: "au" }), unstable_rethrow: error => { if (error?.digest === "DYNAMIC_SERVER_USAGE") throw error } },
    "next/link": { __esModule: true, default: ({ children, prefetch, ...props }) => React.createElement("a", props, children) },
    "next/image": { __esModule: true, default: ({ priority, unoptimized, onError, ...props }) => React.createElement("img", props) },
    "@modules/blog/components/related-products": { __esModule: true, default: () => null },
    ...overrides,
  }
  function load(relative) {
    let filename = path.resolve(root, relative)
    if (!path.extname(filename)) {
      if (fs.existsSync(filename) && fs.statSync(filename).isDirectory()) filename = path.join(filename, "index.tsx")
      else filename += fs.existsSync(filename + ".ts") ? ".ts" : ".tsx"
    }
    if (cache.has(filename)) return cache.get(filename).exports
    const module = { exports: {} }
    cache.set(filename, module)
    const localRequire = createRequire(filename)
    const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), { fileName: filename, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText
    vm.runInNewContext(code, { module, exports: module.exports, URL, URLSearchParams, AbortSignal, console, process: { env: {} }, require(name) {
      if (Object.hasOwn(dependencies, name)) return dependencies[name]
      if (name.startsWith("@lib/")) return load("lib/" + name.slice(5))
      if (name.startsWith("@modules/")) return load("modules/" + name.slice(9))
      if (name.startsWith(".")) return load(path.relative(root, path.resolve(path.dirname(filename), name)))
      return localRequire(name)
    } }, { filename })
    return module.exports
  }
  return { load, calls, productCalls }
}


const markets = [{ id: "r-us", countries: [{ iso_2: "us" }, { iso_2: "in" }] }, { id: "r-gb", countries: [{ iso_2: "gb" }] }, { id: "r-au", countries: [{ iso_2: "au" }] }]
function catalog(options = {}) {
  return fixture({ fetcher: async (url, input) => {
    if (options.fail) throw Error("backend unavailable")
    if (url === "/store/regions") return { regions: markets }
    if (url === "/store/blog-posts") return { blog_posts: [article()], count: 1 }
    if (url === "/store/product-categories") return { product_categories: [
      { handle: "lip-&-eye-care", is_active: true, is_internal: false },
      { handle: "hidden", is_active: false, is_internal: false },
      { handle: "internal", is_active: true, is_internal: true },
    ], count: 3 }
    if (url === "/store/products") {
      const rows = options.rows ? options.rows(input) : [
        { handle: "cream", status: input.query.region_id === "r-gb" ? "draft" : "published" },
        { handle: "draft", status: "draft" }, { handle: "bad/path", status: "published" },
      ]
      return { products: rows, count: options.count ?? rows.length }
    }
    throw Error(url)
  } })
}
test("sitemap excludes unsupported regions, drafts, private categories and invalid routes; every alternate is reciprocal", async () => {
  const f = catalog(), rows = await f.load("app/sitemap.ts").default()
  const byUrl = new Map(rows.map(row => [row.url, row]))
  assert.equal(rows.length, 40)
  // GB has no published products in this fixture, so its category is empty there.
  assert.ok(!byUrl.has("https://www.koveatouch.com/gb/categories/lip-%26-eye-care"))
  for (const country of ["us", "gb", "au"]) {
    for (const route of ["about", "contact", "faq", "how-to-order", "privacy-policy", "refund-policy", "shipping-policy", "terms-of-service"]) {
      assert.ok(byUrl.has(`https://www.koveatouch.com/${country}/${route}`), `Missing public information page: ${country}/${route}`)
    }
    for (const route of ["cart", "checkout", "account", "track-order", "dermatologist-consultation"]) {
      assert.ok(!byUrl.has(`https://www.koveatouch.com/${country}/${route}`), `Unexpected private/unverified route: ${country}/${route}`)
    }
  }
  assert.equal(byUrl.size, rows.length, "Sitemap entries must remain unique")
  for (const row of rows) {
    assert.match(row.url, /^https:\/\/www\.koveatouch\.com\/(us|gb|au)(?:\/|$)/)
    assert.ok(!/draft|hidden|internal|bad|\/in\//.test(row.url))
    for (const [locale, alternate] of Object.entries(row.alternates.languages)) {
      assert.ok(byUrl.has(alternate))
      assert.deepEqual(normal(byUrl.get(alternate).alternates.languages), normal(row.alternates.languages))
      assert.equal(new URL(alternate).pathname.split("/")[1], { "en-US": "us", "en-GB": "gb", "en-AU": "au", "x-default": "us" }[locale])
    }
  }
  const product = byUrl.get("https://www.koveatouch.com/au/products/cream")
  assert.deepEqual(Object.keys(product.alternates.languages).sort(), ["en-AU", "en-US", "x-default"])
  assert.ok(!byUrl.has("https://www.koveatouch.com/gb/products/cream"))
  assert.ok(f.calls.every(call => !call.options.headers && (call.url === "/store/regions"
    ? call.options.next.revalidate <= 3600 : call.options.cache === "no-store")))
})
test("sitemap omits only categories proven empty; unknown memberships and failed reads do not count as empty", async () => {
  const url = "https://www.koveatouch.com/us/categories/lip-%26-eye-care"
  const listed = async categories => (await catalog({ rows: () => [{ handle: "cream", status: "published", ...(categories ? { categories } : {}) }] }).load("app/sitemap.ts").default()).some(row => row.url === url)
  assert.equal(await listed([{ handle: "lip-&-eye-care" }]), true)
  assert.equal(await listed([{ handle: "acne" }]), false)
  assert.equal(await listed([]), false)
  assert.equal(await listed(undefined), true)
  await assert.rejects(catalog({ fail: true }).load("app/sitemap.ts").default(), /backend unavailable/)
})
test("availability is publication-aware and backend failures are errors rather than missing products", async () => {
  const f = catalog(), api = f.load("lib/data/regional-indexing.ts")
  assert.equal((await api.listIndexableProducts(undefined, "cream")).length, 1)
  // Publication does not depend on the region, so it is read once, always live.
  const reads = f.calls.filter(call => call.url === "/store/products")
  assert.equal(reads.length, 1)
  assert.equal(reads[0].options.query.region_id, undefined)
  assert.equal(reads[0].options.cache, "no-store")
  assert.equal((await api.listIndexableProducts(undefined, "missing")).length, 0)
  assert.deepEqual(normal(await api.getCategoryCountries("hidden")), [])
  await assert.rejects(catalog({ fail: true }).load("lib/data/regional-indexing.ts").listIndexableProducts(undefined, "cream"), /backend unavailable/)
})
test("publication changes take effect on the next public read", async () => {
  let status = "published"
  const api = catalog({ rows: () => [{ handle: "cream", status }] }).load("lib/data/regional-indexing.ts")
  assert.equal((await api.listIndexableProducts(undefined, "cream")).length, 1)
  status = "draft"
  assert.equal((await api.listIndexableProducts(undefined, "cream")).length, 0)
})
test("catalog pagination must advance and cannot repeat rows", async () => {
  await assert.rejects(catalog({ rows: () => [], count: 1 }).load("app/sitemap.ts").default(), /stalled/)
  await assert.rejects(catalog({ rows: () => [{ handle: "cream", status: "published" }], count: 2 }).load("app/sitemap.ts").default(), /repeated/)
})
test("regional alternates preserve self-canonicals, filters, encoding and equivalent variants", () => {
  const api = catalog().load("lib/util/regional-alternates.ts")
  const result = api.regionalAlternates({ countryCode: "au", segments: ["categories", "lip-&-eye-care"], searchParams: { page: "2", utm_source: "test" } }, ["us", "gb", "au", "in"])
  assert.equal(result.canonical, "https://www.koveatouch.com/au/categories/lip-%26-eye-care?page=2")
  assert.equal(Object.keys(result.languages).length, 4)
  assert.equal(result.languages["x-default"], result.languages["en-US"])
  assert.equal(api.regionalAlternates({ countryCode: "au", segments: ["store"] }, ["gb", "au"]).languages["x-default"], undefined)
  assert.equal(result.languages["en-AU"], result.canonical)
  const product = api.regionalAlternates({ countryCode: "au", segments: ["products", "cream"], searchParams: { v_id: "variant" }, equivalentProductVariants: true }, ["us", "au"])
  assert.equal(product.canonical, "https://www.koveatouch.com/au/products/cream")
})
