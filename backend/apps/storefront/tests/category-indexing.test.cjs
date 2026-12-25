const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "../src")
function load(relative, mocks = {}) {
  const filename = path.join(root, relative), localRequire = createRequire(filename)
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, URL, console,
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
function page(api, categories = [], getCatalogPage = async () => ({ products: [], count: 1, totalPages: 1, page: 1 })) {
  return load("app/[countryCode]/(main)/categories/[...category]/page.tsx", {
    "@lib/data/categories": { ...api, listCategories: async () => categories },
    "@lib/data/regions": { listRegions: async () => ["us", "gb", "au"].map(country => ({ countries: [{ iso_2: country }] })) },
    "@lib/util/canonical-url": canonical,
    "@lib/util/regional-alternates": load("lib/util/regional-alternates.ts", { "./canonical-url": canonical }),
    "@lib/data/regional-indexing": { getCategoryCountries: async () => ["us", "gb", "au"] },
    "@lib/data/catalog-page": { getCatalogPage },
    "@modules/categories/templates": { default: CategoryTemplate },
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
  for (const [page_, title] of [[1, "Acne | Kovea Touch"], [2, "Acne – Page 2 | Kovea Touch"]]) {
    const route = page(api, [], async () => ({ products: [], count: 13, totalPages: 2, page: page_ }))
    const metadata = await route.generateMetadata(props("us", ["acne"], { page: String(page_) }))
    assert.equal(metadata.title, title)
    assert.equal(metadata.description, "Acne | Kovea Touch category.")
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
  assert.equal(element.type, CategoryTemplate)
  assert.equal(element.props.category, category)
  assert.equal(element.props.sortBy, "price_desc")
  assert.equal(element.props.page, "2")
  assert.equal(element.props.countryCode, "gb")
})
test("static catch-all params preserve real path segments for all regional routes", async () => {
  const params = await page(data(() => []), [{ handle: "acne" }, { handle: "hair-loss/care" }]).generateStaticParams()
  assert.equal(params.length, 6)
  for (const country of ["us", "gb", "au"]) {
    assert.ok(params.some(p => p.countryCode === country && JSON.stringify(p.category) === '["hair-loss","care"]'))
  }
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
