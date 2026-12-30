const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "../src")
function load(file, mocks = {}) {
  const filename = path.join(root, file),
    module = { exports: {} }
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      fileName: filename,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      URL,
      URLSearchParams,
      console,
      require: (name) =>
        Object.hasOwn(mocks, name)
          ? mocks[name]
          : createRequire(filename)(name),
    }
  )
  return module.exports
}
const filters = load("lib/util/store-filters.ts", { "./sun-care": load("lib/util/sun-care.ts") })
const categories = [
  "acne",
  "aging",
  "sensitive-skin/barrier-repair/dry-skin",
  "mild---moderate-pigmentation",
  "stubborn-pigmentation",
].map((handle) => ({ handle, name: handle }))
const product = (id, title, handles = [], amount = 1) => ({
  id,
  title,
  status: "published",
  handle: id,
  created_at: `2026-12-${String(amount).padStart(2, "0")}T00:00:00Z`,
  categories: handles.map((handle) => ({ handle })),
  variants: [{ calculated_price: { calculated_amount: amount } }],
})
const fixture = [
  product("sun", "Sunscreen SPF 50", ["aging"], 3),
  product("dark", "Dark Spot Serum", ["aging"], 2),
  product("sensitive", "Sensitive Skin Cleanser", ["acne"], 1),
  product(
    "membership",
    "Barrier cream",
    ["sensitive-skin/barrier-repair/dry-skin"],
    4
  ),
  product("pigmentation", "Catalog cream", ["stubborn-pigmentation"], 5),
  product("unrelated", "Retinol serum", ["acne"], 6),
]
function data(rows = fixture, error) {
  const calls = []
  const details = []
  const productApi = {
    listProducts: async (input) => {
      calls.push(input)
      if (error) throw error
      const start = (input.pageParam - 1) * 100
      return {
        response: {
          products: rows.slice(start, start + 100),
          count: rows.length,
        },
        nextPage: start + 100 < rows.length ? input.pageParam + 1 : null,
      }
    },
  }
  const discovery = load("lib/data/discovery.ts", {
    "server-only": {},
    react: { cache: (fn) => fn },
    "./products": productApi,
    "@lib/util/guest-render": { GUEST_CACHE_TAG: "guest-catalog" },
    "@lib/config": {
      sdk: {
        client: {
          fetch: async (_url, { query }) => {
            details.push(query)
            return {
              products: rows.slice(query.offset, query.offset + query.limit),
              count: rows.length,
            }
          },
        },
      },
    },
  })
  const api = load("lib/data/store-filters.ts", {
    "./discovery": discovery,
    "@lib/util/catalog-discovery": load("lib/util/catalog-discovery.ts"),
    "server-only": {},
    react: { cache: (fn) => fn },
    "next/navigation": {
      notFound: () => {
        throw Error("NEXT_NOT_FOUND")
      },
    },
    "./catalog-page": {
      catalogPageNumber: (value) => (value === undefined ? 1 : Number(value)),
      getCatalogPage: async (...args) => ({ baseline: args }),
    },
    "./regions": { getRegion: async () => ({ id: "region" }) },
    "./regional-indexing": { listIndexableCategories: async () => categories },
    "@lib/util/store-filters": filters,
    "@lib/util/sort-products": load("lib/util/sort-products.ts"),
    "./products": {
      listProducts: async (input) => {
        calls.push(input)
        if (error) throw error
        const start = (input.pageParam - 1) * 100
        return {
          response: {
            products: rows.slice(start, start + 100),
            count: rows.length,
          },
          nextPage: start + 100 < rows.length ? input.pageParam + 1 : null,
        }
      },
    },
  })
  return { ...api, calls, details }
}
test("target filters use explicit titles and catalog membership without broad ingredient guesses", () => {
  for (const [value, expected] of [
    ["sunscreens", ["sun"]],
    ["dark-spots", ["dark", "pigmentation"]],
    ["sensitive-skin", ["sensitive", "membership"]],
  ]) {
    assert.deepEqual(
      fixture
        .filter(filters.storeFilter(value, categories).matches)
        .map((p) => p.id),
      expected
    )
  }
  assert.equal(
    filters
      .storeFilter("sunscreens", categories)
      .matches(product("x", "Sunflower serum")),
    false
  )
})
for (const country of ["us", "gb", "au"]) {
  test(`${country}: combined filters intersect; aliases, unknown values and empty results stay bounded`, async () => {
    const api = data()
    assert.deepEqual(
      Array.from(
        (
          await api.getStoreCatalogPage(
            country,
            undefined,
            "created_at",
            "sunscreens",
            "aging"
          )
        ).products,
        (p) => p.id
      ),
      ["sun"]
    )
    assert.equal(
      (
        await api.getStoreCatalogPage(
          country,
          undefined,
          "created_at",
          "sunscreens",
          "acne-texture"
        )
      ).count,
      0
    )
    assert.deepEqual(
      Array.from(
        (
          await api.getStoreCatalogPage(
            country,
            undefined,
            "price_asc",
            "acne",
            "sensitive-skin"
          )
        ).products,
        (p) => p.id
      ),
      ["sensitive"]
    )
    assert.equal(
      (
        await api.getStoreCatalogPage(
          country,
          undefined,
          "created_at",
          "unknown",
          "aging"
        )
      ).count,
      0
    )
    assert.equal(
      (
        await api.getStoreCatalogPage(
          country,
          undefined,
          "created_at",
          ["acne", "aging"],
          "aging"
        )
      ).count,
      0
    )
    assert.ok(
      api.calls.every(
        (call) =>
          call.countryCode === country &&
          call.queryParams.fields.includes("*variants.calculated_price")
      )
    )
    assert.ok(
      api.details.length &&
        api.details.every((query) => query.fields.includes("*categories"))
    )
  })
}
test("complete matching set is filtered before price sorting, count and pagination, including beyond 100", async () => {
  const rows = Array.from({ length: 100 }, (_, i) =>
    product(`other-${i}`, "Retinol", [], 1)
  )
  rows.push(
    ...Array.from({ length: 15 }, (_, i) =>
      product(`sun-${i}`, "Sunscreen", ["aging"], i + 1)
    )
  )
  const api = data(rows)
  const result = await api.getStoreCatalogPage(
    "gb",
    "2",
    "price_desc",
    "sunscreens",
    "aging"
  )
  assert.equal(result.count, 15)
  assert.equal(result.totalPages, 2)
  assert.deepEqual(
    Array.from(result.products, (p) => p.id),
    ["sun-2", "sun-1", "sun-0"]
  )
  assert.equal(api.calls.length, 2)
  await assert.rejects(
    api.getStoreCatalogPage("gb", "3", "created_at", "sunscreens"),
    /NEXT_NOT_FOUND/
  )
})
test("unfiltered and unrelated single legacy selections retain existing listing behavior; failures propagate", async () => {
  const api = data()
  assert.ok((await api.getStoreCatalogPage("us")).baseline)
  assert.ok(
    (await api.getStoreCatalogPage("us", "2", "price_asc", "moisturizers"))
      .baseline
  )
  assert.equal(api.calls.length, 0)
  await assert.rejects(
    data([], Error("outage")).getStoreCatalogPage(
      "us",
      undefined,
      undefined,
      "sunscreens"
    ),
    /outage/
  )
})
test("filtered routes retain regional canonicals, reciprocal alternates, noindex and existing category redirects", async () => {
  const canonical = load("lib/util/canonical-url.ts")
  const alternates = load("lib/util/regional-alternates.ts", {
    "./canonical-url": canonical,
  })
  const redirect = load("lib/util/store-category-redirect.ts", {
    "./category-path": load("lib/util/category-path.ts"),
  })
  for (const country of ["us", "gb", "au"]) {
    const api = data()
    const route = load("app/[countryCode]/(main)/store/page.tsx", {
      "@lib/util/market-name": load("lib/util/market-name.ts"),
      "@lib/util/regional-alternates": alternates,
      "@lib/data/regional-indexing": {
        getRegionalCountries: async () => ["us", "gb", "au"],
        listIndexableCategories: async () => categories,
      },
      "@lib/data/store-filters": api,
      "@lib/util/store-category-redirect": redirect,
      "next/navigation": {
        redirect: (destination) => {
          throw Error(`REDIRECT:${destination}`)
        },
      },
      "@modules/store/templates": { default: () => null },
    })
    for (const query of [
      { category: "sunscreens" },
      { concern: "dark-spots" },
      { concern: "sensitive-skin" },
      { category: "sunscreens", concern: "aging" },
    ]) {
      const props = {
        params: Promise.resolve({ countryCode: country }),
        searchParams: Promise.resolve(query),
      }
      const meta = await route.generateMetadata(props)
      assert.equal(meta.robots.index, false)
      assert.equal(meta.robots.follow, true)
      assert.equal(
        meta.alternates.canonical,
        canonical.buildCanonicalUrl({
          countryCode: country,
          segments: ["store"],
          searchParams: query,
        })
      )
      assert.equal(Object.keys(meta.alternates.languages).length, 4)
      const element = await route.default(props)
      assert.ok(element.props.label && element.props.label !== "All products")
    }
    await assert.rejects(
      route.default({
        params: Promise.resolve({ countryCode: country }),
        searchParams: Promise.resolve({ concern: "acne-texture", page: "2" }),
      }),
      new RegExp(`REDIRECT:/${country}/categories/acne\\?page=2`)
    )
  }
})
