const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
function load(file, mocks) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, URLSearchParams, require: name => mocks[name] })
  return module.exports
}
const jsx = (type, props) => ({ type, props })
function nodes(tree) {
  if (!tree || typeof tree !== "object") return []
  if (Array.isArray(tree)) return tree.flatMap(nodes)
  return [tree, ...nodes(tree.props?.children)]
}
for (const [country, currency] of [["us", "usd"], ["gb", "gbp"], ["au", "aud"]]) {
  test(`${country}: search trims input, preserves regional results and pagination`, async () => {
    const calls = []
    const Search = load("app/[countryCode]/(main)/search/page.tsx", {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      "@lib/data/regions": { getRegion: async c => ({ id: c, currency_code: currency }) },
      "@lib/data/search": { searchProducts: async (...args) => {
        calls.push(args)
        return { products: [{ id: "serum", handle: "serum" }], count: 14, totalPages: 2 }
      } },
      "@lib/data/catalog-page": { catalogPageNumber: value => Number(value || 1) },
      "next/navigation": { notFound: () => { throw Error("404") } },
      "@modules/products/components/product-preview": { default: "preview" },
      "@modules/common/components/localized-client-link": { default: "link" },
    })
    const tree = await Search.default({ params: Promise.resolve({ countryCode: country }), searchParams: Promise.resolve({ q: "  lip & eye  " }) })
    assert.deepEqual(calls[0], [country, "lip & eye", 1])
    assert.equal(nodes(tree).find(n => n.type === "form").props.action, `/${country}/search`)
    assert.equal(nodes(tree).find(n => n.type === "preview").props.region.currency_code, currency)
    assert.equal(nodes(tree).find(n => n.type === "link").props.href, "/search?q=lip+%26+eye&page=2")
    assert.deepEqual(JSON.parse(JSON.stringify(Search.metadata.robots)), { index: false, follow: true })
    calls.length = 0
    await Search.default({ params: Promise.resolve({ countryCode: country }), searchParams: Promise.resolve({ q: " " }) })
    assert.equal(calls.length, 0, "Empty search must not fetch the catalog")
  })
}
test("category reads see newly published fixtures immediately without disabling unrelated caches", async () => {
  let published = false
  const calls = []
  const cache = new Map()
  const api = load("lib/data/products.ts", {
    "@lib/config": { sdk: { client: { fetch: async (route, options) => {
      calls.push(options)
      const key = JSON.stringify(options.query)
      if (options.cache === "force-cache" && cache.has(key)) return cache.get(key)
      const response = { products: published ? [{ id: "new-product" }] : [], count: published ? 1 : 0 }
      if (options.cache === "force-cache") cache.set(key, response)
      return response
    } } } },
    "@lib/util/sort-products": { sortProducts: rows => rows },
    "./cookies": { getAuthHeaders: async () => ({}), getCacheOptions: async () => ({ tags: ["products"] }) },
    "./regions": { getRegion: async () => ({ id: "region" }) },
  })
  const query = { countryCode: "gb", queryParams: { category_id: ["body"] } }
  assert.equal((await api.listProducts(query)).response.count, 0)
  published = true
  assert.equal((await api.listProducts(query)).response.count, 1)
  assert.equal(calls[0].cache, "no-store")
  await api.listProducts({ countryCode: "us" })
  assert.equal(calls.at(-1).cache, "force-cache")
  assert.equal(calls.at(-1).next.revalidate, 60)
})
test("mobile concerns match desktop category paths and branding is customer-facing", () => {
  const { skinConcernLinks } = load("lib/util/storefront-navigation.ts", {})
  const nav = fs.readFileSync(path.join(root, "modules/layout/templates/nav/index.tsx"), "utf8")
  const menu = fs.readFileSync(path.join(root, "modules/layout/components/side-menu/index.tsx"), "utf8")
  assert.equal(skinConcernLinks.length, 16)
  for (const source of [nav, menu]) for (const list of ["concernLinks.map", "productTypeLinks.map", "/categories/hair-loss/care"]) assert.ok(source.includes(list), list)
  for (const file of ["modules/layout/components/side-menu/index.tsx", "modules/account/components/register/index.tsx", "app/[countryCode]/(checkout)/layout.tsx"]) {
    const source = fs.readFileSync(path.join(root, file), "utf8")
    assert.ok(!source.includes("Medusa Store"))
    assert.ok(source.includes("Kovea Touch"))
  }
})
