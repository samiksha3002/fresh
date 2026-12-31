const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "../src")
function load(relative, mocks = {}, globals = {}) {
  const filename = path.join(root, relative), localRequire = createRequire(filename)
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, URL, console, ...globals,
    require: name => mocks[name] ?? localRequire(name) })
  return module.exports
}
function data(read) {
  const calls = []
  const api = load("lib/data/categories.ts", {
    "@lib/config": { sdk: { client: { fetch: async (_url, options) => {
      calls.push(options)
      return { product_categories: await read(options.query.handle), count: 1 }
    } } } },
    "./cookies": { getCacheOptions: async () => ({ tags: ["category-fixture"] }) },
  })
  return { ...api, calls }
}
const canonical = load("lib/util/canonical-url.ts")
const CategoryTemplate = () => null
const questionData = load("lib/util/category-questions.ts")
const { default: CategoryQuestions } = load("modules/categories/components/questions/index.tsx", { "@lib/util/category-questions": questionData })
const alternates = load("lib/util/regional-alternates.ts", { "./canonical-url": canonical })
function buildCatalog(listRegions) {
  return load("lib/data/build-catalog.ts", { "@lib/util/regional-alternates": alternates, "./regions": { listRegions } }, { setTimeout, clearTimeout, console: { warn() {} } })
}
const allRegions = async () => ["us", "gb", "au"].map(country => ({ countries: [{ iso_2: country }] }))
function page(api, categories = [], getCatalogPage = async () => ({ products: [], count: 1, totalPages: 1, page: 1 })) {
  return load("app/[countryCode]/(main)/categories/[...category]/page.tsx", {
    "@lib/data/categories": { ...api, listCategories: async () => categories },
    "@lib/data/build-catalog": buildCatalog(allRegions),
    "@lib/util/canonical-url": canonical,
    "@lib/util/market-name": load("lib/util/market-name.ts"),
    "@lib/util/product-jsonld": load("lib/util/product-jsonld.ts"),
    "@lib/util/structured-data": load("lib/util/structured-data.ts", { "./canonical-url": canonical, "../business-contact": load("lib/business-contact.ts") }),
    "@lib/util/regional-alternates": alternates,
    "@lib/data/regional-indexing": { getCategoryCountries: async () => ["us", "gb", "au"] },
    "@lib/data/store-filters": { getCategoryListing: (country, page, sort, category) => getCatalogPage(country, page, sort, category.id) },
    "@modules/categories/templates": { default: CategoryTemplate },
    "@modules/categories/components/questions": { default: CategoryQuestions },
    "next/navigation": { notFound: () => { throw Error("NEXT_NOT_FOUND") } },
  })
}
const props = (country, category, searchParams = {}) => ({ params: Promise.resolve({ countryCode: country, category }), searchParams: Promise.resolve(searchParams) })
const ampersands = ["dark-knees-&-elbows", "dark-underarms-&-dark-neck", "kp-&-strawberry-legs", "lip-&-eye-care"]

test("KP and lip/eye descriptions remain category-specific even when catalog descriptions are duplicated", async () => {
  for (const country of ["us", "gb", "au"]) {
    const descriptions = []
    for (const handle of ["kp-&-strawberry-legs", "lip-&-eye-care"]) {
      const category = { id: "category", handle, name: handle, description: "Duplicated catalog description" }
      const metadata = await page(data(() => [category])).generateMetadata(props(country, handle.split("/")))
      assert.notEqual(metadata.description, category.description)
      assert.ok(metadata.description.length > 100 && metadata.description.length <= 160)
      assert.equal(metadata.robots, undefined)
      descriptions.push(metadata.description)
    }
    assert.notEqual(descriptions[0], descriptions[1])
    assert.match(descriptions[0], /KP and strawberry legs/)
    assert.match(descriptions[1], /lip and eye care/)
    const category = { id: "acne", handle: "acne", name: "Acne", description: "Existing acne description" }
    assert.equal((await page(data(() => [category])).generateMetadata(props(country, ["acne"]))).description, category.description)
  }
})
test("main categories answer common questions with a source, on their first page only", async () => {
  const { renderToStaticMarkup } = require("react-dom/server")
  const React = require("react")
  for (const handle of ["acne", "oily-skin", "aging", "sensitive-skin/barrier-repair/dry-skin", "large-pores/texture", "body-pigmentation", "brightening-uneven-tone", "hair-loss/care", "moisturizers-general", "serums-retinoids", "exfoliants", "toners-essences-pads"]) {
    const html = renderToStaticMarkup(React.createElement(CategoryQuestions, { handle }))
    const count = questionData.categoryQuestions(handle).length
    assert.ok(count > 0, handle)
    assert.equal(html.split("<h3").length - 1, count)
    assert.equal(html.split("Source: ").length - 1, count)
  }
  for (const handle of ["constructor", "supplements"]) assert.equal(renderToStaticMarkup(React.createElement(CategoryQuestions, { handle })), "")
  const api = data(() => [{ id: "category", name: "Acne", handle: "acne" }])
  const shown = async (page_, count) => (await page(api, [], async () => ({ products: [], count, totalPages: 2, page: page_ })).default(props("us", ["acne"], { page: String(page_) }))).props.children.some(child => child?.type === CategoryQuestions)
  assert.equal(await shown(1, 13), true)
  assert.equal(await shown(2, 13), false)
  assert.equal(await shown(1, 0), false)
})
test("a category saved without a description gets one in search and on the page; saved copy always wins", async () => {
  const seen = new Set()
  for (const handle of ["body-care", "brightening-uneven-tone", "cleansers-body-washes", "deodorants-underarm-care", "exfoliants", "facial-oils", "masks-patches", "moisturizers-general", "serums-retinoids", "sets-bundles", "supplements", "toners-essences-pads"]) {
    const category = { id: handle, handle, name: handle, description: "" }
    const route = page(data(() => [category]))
    const { description } = await route.generateMetadata(props("us", [handle]))
    assert.ok(description.length > 100 && description.length <= 160, `${handle}: ${description.length}`)
    seen.add(description)
    const template = (await route.default(props("us", [handle]))).props.children.find(child => child.type === CategoryTemplate)
    assert.equal(template.props.category.description, description)
    const saved = page(data(() => [{ ...category, description: "Saved copy" }]))
    assert.equal((await saved.generateMetadata(props("us", [handle]))).description, "Saved copy")
  }
  assert.equal(seen.size, 12)
  const unknown = await page(data(() => [{ id: "x", handle: "new-range", name: "New", description: "" }])).generateMetadata(props("us", ["new-range"]))
  assert.match(unknown.description, /^Shop New at Kovea Touch US\./)
})
for (const handle of ampersands) {
  test(`escaped route handle resolves the real category: ${handle}`, async () => {
    const category = { id: "category", handle, name: handle, products: [{ id: "p1" }], category_children: [] }
    const api = data(candidate => candidate === handle ? [category] : [])
    assert.equal(await api.getCategoryByHandle([handle.replaceAll("&", "%26")]), category)
    assert.deepEqual(api.calls.map(c => c.query.handle), [handle.replaceAll("&", "%26"), handle])
    assert.ok(api.calls.every(c => c.next.revalidate === 60))
    assert.ok(api.calls.every(c => c.query.fields === "id,name,handle,description,*category_children,*parent_category"))
  })
}
test("exact decoded handles and literal percent handles are preferred without a second lookup", async () => {
  for (const handle of ["lip-&-eye-care", "literal-%26", "literal-%", "hair-loss/care"]) {
    const category = { handle }
    const api = data(candidate => candidate === handle ? [category] : [])
    assert.equal(await api.getCategoryByHandle(handle.split("/")), category)
    assert.equal(api.calls.length, 1)
  }
})
test("decoding is bounded to one fallback; malformed and missing handles remain missing", async () => {
  for (const handle of ["missing", "bad-%ZZ", "missing-%2526"]) {
    const api = data(() => [])
    assert.equal(await api.getCategoryByHandle([handle]), null)
    assert.equal(api.calls.length, handle === "missing-%2526" ? 2 : 1)
  }
})
for (const country of ["us", "gb", "au"]) {
  test(`${country}: stored handles produce absolute regional canonicals, encoded exactly once`, async () => {
    for (const handle of ["acne", ...ampersands, "sensitive-skin/barrier-repair/dry-skin", "literal-%26"]) {
      const category = { id: "category", name: "Skin care", description: "Category", handle }
      const api = data(candidate => candidate === handle ? [category] : [])
      const route = page(api)
      const input = handle.includes("&") ? [handle.replaceAll("&", "%26")] : handle.split("/")
      const metadata = await route.generateMetadata(props(country, input))
      const expected = `https://www.koveatouch.com/${country}/categories/` + handle.split("/").map(encodeURIComponent).join("/")
      assert.equal(metadata.alternates.canonical, expected)
      assert.equal(metadata.robots, undefined)
    }
  })
}
test("empty categories are noindex until the live count is positive; failed counts are errors, not empty", async () => {
  const api = data(() => [{ id: "category", name: "Acne", handle: "acne" }])
  let count = 0
  const route = page(api, [], async () => ({ products: [], count, totalPages: 1, page: 1 }))
  for (const country of ["us", "gb", "au"]) {
    count = 0
    const empty = await route.generateMetadata(props(country, ["acne"]))
    assert.equal(empty.robots.index, false)
    assert.equal(empty.robots.follow, true)
    count = 1
    assert.equal((await route.generateMetadata(props(country, ["acne"]))).robots, undefined)
  }
  await assert.rejects(page(api, [], async () => { throw Error("count unavailable") }).generateMetadata(props("us", ["acne"])), /count unavailable/)
})
test("later pages have their own title; page 1 is unchanged", async () => {
  const api = data(() => [{ id: "category", name: "Acne", handle: "acne" }])
  for (const [page_, title] of [[1, "Acne | Kovea Touch US"], [2, "Acne – Page 2 | Kovea Touch US"]]) {
    const route = page(api, [], async () => ({ products: [], count: 13, totalPages: 2, page: page_ }))
    const metadata = await route.generateMetadata(props("us", ["acne"], { page: String(page_) }))
    assert.equal(metadata.title, title)
    assert.equal(metadata.description, "Shop Acne at Kovea Touch US. Compare products, sizes and prices.")
  }
})
test("canonical query preserves pagination/filters and removes sorting, page 1 and campaign tracking", async () => {
  const api = data(() => [{ id: "category", name: "Acne", handle: "acne" }])
  const metadata = await page(api).generateMetadata(props("au", ["acne"], { page: "2", sortBy: "price_desc", concern: ["acne", "oily"], utm_source: "test", gclid: "tracking" }))
  assert.equal(metadata.alternates.canonical, "https://www.koveatouch.com/au/categories/acne?concern=acne&concern=oily&page=2")
  const first = await page(api).generateMetadata(props("au", ["acne"], { page: "1", sortBy: "created_at", srsltid: "merchant" }))
  assert.equal(first.alternates.canonical, "https://www.koveatouch.com/au/categories/acne")
  assert.equal(first.alternates.languages["en-GB"], "https://www.koveatouch.com/gb/categories/acne")
})
test("category rendering preserves category identity, product membership, sort, page and country", async () => {
  const category = { id: "category", handle: "lip-&-eye-care", name: "Lip care", products: [{ id: "p1" }], category_children: [{ id: "child" }] }
  const api = data(handle => handle === category.handle ? [category] : [])
  const element = await page(api).default(props("gb", ["lip-%26-eye-care"], { sortBy: "price_desc", page: "2" }))
  const [script, template] = element.props.children
  assert.equal(template.type, CategoryTemplate)
  assert.equal(template.props.category, category)
  assert.equal(template.props.sortBy, "price_desc")
  assert.equal(template.props.page, "2")
  assert.equal(template.props.countryCode, "gb")
  const trail = JSON.parse(script.props.dangerouslySetInnerHTML.__html)
  assert.equal(trail["@type"], "BreadcrumbList")
  assert.deepEqual(trail.itemListElement.map(item => item.item), ["gb", "gb/store", "gb/categories/lip-%26-eye-care"].map(path => `https://www.koveatouch.com/${path}`))
})
test("static catch-all params preserve real path segments for all regional routes", async () => {
  const params = await page(data(() => []), [{ handle: "acne" }, { handle: "hair-loss/care" }]).generateStaticParams()
  assert.equal(params.length, 6)
  for (const country of ["us", "gb", "au"]) {
    assert.ok(params.some(p => p.countryCode === country && JSON.stringify(p.category) === '["hair-loss","care"]'))
  }
})
test("incomplete or failed store reads stop the build instead of returning empty pages", async () => {
  const stopped = /BUILD STOPPED: the store API did not return complete/
  for (const categories of [[], undefined, [{ handle: "acne" }, { handle: "" }]]) {
    // undefined must reach the page as an invalid list, not the default.
    const api = page(data(() => []), categories === undefined ? null : categories)
    await assert.rejects(api.generateStaticParams(), stopped)
  }
  let calls = 0
  const api = buildCatalog(allRegions)
  assert.equal(await api.readForBuild("product", async () => { if (++calls < 3) throw Error("timeout"); return "ok" }, () => undefined), "ok")
  assert.equal(calls, 3)
  await assert.rejects(api.readForBuild("product", async () => { throw Error("HTTP 502") }, () => undefined), /product data \(HTTP 502\)/)
  await assert.rejects(buildCatalog(async () => (await allRegions()).slice(0, 2)).buildCountries(), /missing markets: au/)
  await assert.rejects(buildCatalog(async () => undefined).buildCountries(), /invalid region list/)

  const products = (count, rows) => load("app/[countryCode]/(main)/products/[handle]/page.tsx", {
    react: { cache: fn => fn }, "react/jsx-runtime": {}, "next/navigation": {},
    "@lib/data/build-catalog": api, "@lib/data/regions": {}, "@lib/data/regional-indexing": {}, "@modules/products/templates": {},
    "@lib/util/structured-data": {}, "@lib/util/regional-alternates": alternates, "@lib/util/product-seo": {}, "@lib/util/product-market-countries": load("lib/util/product-market-countries.ts", {}), "@lib/util/canonical-url": canonical, "@lib/util/product-jsonld": {},
    "@lib/data/products": { listProducts: async () => ({ response: { count, products: Array.from({ length: rows }, (_, i) => ({ handle: "p" + i })) } }) },
  })
  assert.equal((await products(190, 100).generateStaticParams()).length, 300)
  await assert.rejects(products(190, 40).generateStaticParams(), /40 of 100 products/)
  await assert.rejects(products(0, 0).generateStaticParams(), /empty list/)
})
test("missing categories use notFound; backend and Next control-flow errors are not converted to 404", async () => {
  const missing = page(data(() => []))
  await assert.rejects(missing.generateMetadata(props("us", ["missing"])), /NEXT_NOT_FOUND/)
  await assert.rejects(missing.default(props("us", ["missing"])), /NEXT_NOT_FOUND/)
  for (const error of [Error("backend unavailable"), Object.assign(Error("Dynamic server usage"), { digest: "DYNAMIC_SERVER_USAGE" })]) {
    const route = page(data(() => { throw error }))
    await assert.rejects(route.generateMetadata(props("au", ["lip-%26-eye-care"])), actual => actual === error)
    await assert.rejects(route.default(props("au", ["lip-%26-eye-care"])), actual => actual === error)
  }
})
