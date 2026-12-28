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
      Intl,
      console,
      require: (key) =>
        Object.hasOwn(mocks, key)
          ? mocks[key]
          : key.endsWith(".module.css")
            ? { __esModule: true, default: {} }
            : createRequire(filename)(key),
    }
  )
  return module.exports
}
const util = load("lib/util/catalog-discovery.ts")
const product = (id, brand = "COSRX", verified = true) => ({
  id,
  title: id,
  handle: id,
  status: "published",
  created_at: "2026-12-20",
  metadata: { brand, brand_verified: verified },
  variants: [],
})

test("brands use explicit verification, remove empty/case duplicates and preserve punctuation", () => {
  assert.deepEqual(
    Array.from(
      util.catalogBrands([
        product("a"),
        product("b", "cosrx"),
        product("c", "Unofficial", false),
        product("d", " "),
        product("e", "Dr. Sheth’s"),
      ])
    ),
    ["COSRX", "Dr. Sheth’s"]
  )
  assert.equal(util.inKBeautyEdit(product("a")), true)
  assert.equal(util.inKBeautyEdit(product("a", "COSRX", false)), false)
  assert.equal(util.inKBeautyEdit(product("a", "Invented Korean Brand")), false)
})

test("discovery traverses beyond 100, enforces publication, rejects duplicate/stalled pages and propagates outages", async () => {
  const rows = Array.from({ length: 125 }, (_, i) => product(String(i)))
  rows[10].status = "draft"
  const calls = []
  const api = (listProducts) =>
    load("lib/data/discovery.ts", {
      "server-only": {},
      react: { cache: (fn) => fn },
      "./products": { listProducts },
      "@lib/util/guest-render": { GUEST_CACHE_TAG: "guest-catalog" },
      "@lib/config": {
        sdk: {
          client: {
            fetch: async (_url, { query }) => ({
              products: rows.slice(query.offset, query.offset + query.limit),
              count: rows.length,
            }),
          },
        },
      },
    }).getDiscoveryCatalog
  const all = await api(async (input) => {
    calls.push(input)
    const start = (input.pageParam - 1) * 100
    return {
      response: { products: rows.slice(start, start + 100) },
      nextPage: start ? null : 2,
    }
  })("au")
  assert.equal(all.length, 124)
  assert.ok(
    calls.every(
      (call) =>
        call.countryCode === "au" &&
        call.queryParams.fields.includes("inventory_quantity")
    )
  )
  await assert.rejects(
    api(async () => ({ response: { products: [rows[0]] }, nextPage: 2 }))("us"),
    /repeated/
  )
  await assert.rejects(
    api(async () => ({ response: { products: [] }, nextPage: 2 }))("us"),
    /stalled/
  )
  await assert.rejects(
    api(async () => {
      throw Error("offline")
    })("gb"),
    /offline/
  )
})

test("brand and curated edit filters combine with categories before sorting and pagination", async () => {
  const rows = Array.from({ length: 115 }, (_, i) => ({
    ...product(String(i), i < 100 ? "Other" : "COSRX"),
    categories: [{ handle: "acne" }],
    variants: [{ calculated_price: { calculated_amount: i } }],
  }))
  const getStoreCatalogPage = load("lib/data/store-filters.ts", {
    "server-only": {},
    react: { cache: (fn) => fn },
    "next/navigation": {
      notFound: () => {
        throw Error("404")
      },
    },
    "./catalog-page": {
      catalogPageNumber: (value) => Number(value || 1),
      getCatalogPage: () => {
        throw Error("unfiltered")
      },
    },
    "./regions": { getRegion: async () => ({ id: "au" }) },
    "./regional-indexing": {
      listIndexableCategories: async () => [{ handle: "acne", name: "Acne" }],
    },
    "./discovery": { getDiscoveryCatalog: async () => rows },
    "@lib/util/catalog-discovery": util,
    "@lib/util/store-filters": load("lib/util/store-filters.ts"),
    "@lib/util/sort-products": load("lib/util/sort-products.ts"),
  }).getStoreCatalogPage
  const result = await getStoreCatalogPage(
    "au",
    "2",
    "price_desc",
    "acne",
    undefined,
    " cosrx "
  )
  assert.equal(result.count, 15)
  assert.deepEqual(
    Array.from(result.products, (p) => p.id),
    ["102", "101", "100"]
  )
  assert.equal(result.label, "Acne · COSRX")
  assert.equal(
    (
      await getStoreCatalogPage(
        "au",
        undefined,
        undefined,
        undefined,
        undefined,
        ["COSRX", "Other"]
      )
    ).count,
    0
  )
  assert.equal(
    (
      await getStoreCatalogPage(
        "au",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "k-beauty"
      )
    ).count,
    15
  )
  assert.equal(
    (
      await getStoreCatalogPage(
        "au",
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        "unknown"
      )
    ).count,
    0
  )
})

function cardFixture(country, overrides = {}, fail = false) {
  let state = [],
    cursor = 0
  const calls = []
  const fixture = {
    id: "p",
    title: "Hair shampoo",
    handle: "shampoo",
    description: "Catalog description.",
    thumbnail: "https://example.com/one.jpg",
    images: [
      { url: "https://example.com/one.jpg" },
      { url: "https://example.com/two.jpg" },
    ],
    variants: [
      {
        id: "small",
        options: [{ value: "100 ml" }],
        manage_inventory: true,
        inventory_quantity: 4,
        calculated_price: { calculated_amount: 12, currency_code: "usd" },
      },
      {
        id: "large",
        options: [{ value: "200 ml" }],
        manage_inventory: true,
        inventory_quantity: 2,
        calculated_price: { calculated_amount: 20, currency_code: "gbp" },
      },
    ],
    ...overrides,
  }
  const Card = load("modules/home/components/hair-care/product-card.tsx", {
    react: {
      useState: (initial) => {
        const index = cursor++
        if (!(index in state))
          state[index] = typeof initial === "function" ? initial() : initial
        return [
          state[index],
          (value) => {
            state[index] = value
          },
        ]
      },
    },
    "next/navigation": { useParams: () => ({ countryCode: country }) },
    "next/image": { __esModule: true, default: "img" },
    "@modules/common/components/localized-client-link": {
      __esModule: true,
      default: "a",
    },
    "@lib/util/catalog-discovery": util,
    "@lib/util/add-to-cart": {
      ADDED: "Added to your cart.",
      addProblem: (error) => "Problem: " + error.message,
      recentlyAdded: () => false,
      addToCart: async (input) => {
        calls.push(input)
        if (fail) throw Error("stock changed")
        return { id: "cart" }
      },
    },
    "@lib/util/ecommerce": {
      cartEcommerceData: () => ({}),
      trackEcommerce: () => {},
    },
  }).default
  function render() {
    cursor = 0
    return Card({ product: fixture })
  }
  function nodes(tree) {
    if (!tree || typeof tree !== "object") return []
    return [tree, ...[tree.props?.children].flat(Infinity).flatMap(nodes)]
  }
  return { render, nodes, calls }
}
test("gallery arrows and dots change only the current card; duplicate images are removed", () => {
  const card = cardFixture("us")
  let nodes = card.nodes(card.render())
  assert.equal(
    nodes.find((n) => n.type === "img").props.src,
    "https://example.com/one.jpg"
  )
  nodes
    .find((n) => n.props?.["aria-label"] === "Next image of Hair shampoo")
    .props.onClick()
  nodes = card.nodes(card.render())
  assert.equal(
    nodes.find((n) => n.type === "img").props.src,
    "https://example.com/two.jpg"
  )
  assert.equal(
    nodes.find(
      (n) => n.props?.["aria-label"] === "Show image 2 of Hair shampoo"
    ).props["aria-pressed"],
    true
  )
  nodes
    .find((n) => n.props?.["aria-label"] === "Previous image of Hair shampoo")
    .props.onClick()
  assert.equal(
    card.nodes(card.render()).find((n) => n.type === "img").props.src,
    "https://example.com/one.jpg"
  )
  const single = cardFixture("us", { images: [] })
  assert.equal(
    single
      .nodes(single.render())
      .filter((n) => n.props?.["aria-label"]?.startsWith("Next image")).length,
    0
  )
})
for (const country of ["us", "gb", "au"])
  test(`${country}: size selection sends the correct variant and country to the established cart action`, async () => {
    const card = cardFixture(country)
    let nodes = card.nodes(card.render())
    nodes
      .find((n) => n.type === "select")
      .props.onChange({ target: { value: "large" } })
    nodes = card.nodes(card.render())
    assert.equal(
      nodes.find((n) => n.props?.["data-testid"] === "hair-price").props
        .children,
      new Intl.NumberFormat(
        country === "gb" ? "en-GB" : country === "au" ? "en-AU" : "en-US",
        { style: "currency", currency: "GBP" }
      ).format(20)
    )
    await nodes
      .find((n) => n.props?.["data-testid"] === "hair-add-to-cart")
      .props.onClick()
    assert.equal(
      JSON.stringify(card.calls),
      JSON.stringify([
        { variantId: "large", quantity: 1, countryCode: country },
      ])
    )
    assert.equal(
      card.nodes(card.render()).find((n) => n.props?.role === "status").props
        .children,
      "Added to your cart."
    )
  })
test("out of stock/unpriced variants cannot add; cart failures are visible and recoverable", async () => {
  for (const variants of [
    [
      {
        id: "out",
        manage_inventory: true,
        inventory_quantity: 0,
        calculated_price: { calculated_amount: 5 },
      },
    ],
    [{ id: "missing" }],
    [],
  ]) {
    const card = cardFixture("us", { variants })
    const button = card
      .nodes(card.render())
      .find((n) => n.props?.["data-testid"] === "hair-add-to-cart")
    assert.equal(button.props.disabled, true)
    await button.props.onClick()
    assert.equal(card.calls.length, 0)
  }
  const card = cardFixture("us", {}, true)
  await card
    .nodes(card.render())
    .find((n) => n.props?.["data-testid"] === "hair-add-to-cart")
    .props.onClick()
  const nodes = card.nodes(card.render())
  assert.match(
    nodes.find((n) => n.props?.role === "status").props.children,
    /Problem: stock changed/
  )
  assert.equal(
    nodes.find((n) => n.props?.["data-testid"] === "hair-add-to-cart").props
      .disabled,
    false
  )
})
