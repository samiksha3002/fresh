const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "../src")
const plain = (value) => JSON.parse(JSON.stringify(value))
function load(file, mocks) {
  const filename = path.join(root, file)
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    console: { log() {}, error() {} },
    require: (name) => (name in mocks ? mocks[name] : createRequire(filename)(name)),
  })
  return module.exports
}

const regions = {
  us: { id: "reg_us", currency_code: "usd" },
  gb: { id: "reg_gb", currency_code: "gbp" },
  au: { id: "reg_au", currency_code: "aud" },
}
function shop({ price = () => 12, fail, region = (country) => regions[country] } = {}) {
  const calls = [], saved = [], tags = []
  const api = load("lib/data/cart.ts", {
    "@lib/config": { sdk: { store: { cart: {
      create: async (...args) => {
        calls.push(["create", ...plain(args)])
        if (fail) throw fail
        const [body] = args
        const { currency_code } = Object.values(regions).find(({ id }) => id === body.region_id)
        return { cart: { id: "cart_new", region_id: body.region_id, currency_code,
          items: body.items.map((item) => ({ ...item, unit_price: price(currency_code) })) } }
      },
      createLineItem: async (...args) => { calls.push(["add", ...plain(args)]); return { cart: {} } },
    } } } },
    "@lib/util/medusa-error": { __esModule: true, default: (error) => { throw error } },
    "next/cache": { revalidateTag: (tag) => tags.push(tag) },
    "next/navigation": { redirect() {} },
    "./cookies": {
      getCartId: async () => undefined,
      setCartId: async (id) => saved.push(id),
      getAuthHeaders: async () => ({ authorization: "fixture-auth" }),
      getCacheTag: async (tag) => tag + "-fixture",
    },
    "./regions": { getRegion: async (country) => region(country) },
    "@lib/data/locale-actions": { getLocale: async () => null },
    "./cart-region": { synchronizeCartRegion: async () => { throw Error("There is no cart to synchronize") } },
  })
  return { add: (countryCode) => api.addToCart({ variantId: "variant_a", quantity: 2, countryCode }), calls, saved, tags }
}

for (const country of ["us", "gb", "au"])
  test(`${country}: the first item creates the cart in one request, in its own region and currency`, async () => {
    const s = shop()
    const cart = await s.add(country)
    assert.deepEqual(s.calls, [["create",
      { region_id: regions[country].id, items: [{ variant_id: "variant_a", quantity: 2 }] },
      { fields: "+items.total,+items.tax_total" },
      { authorization: "fixture-auth" },
    ]])
    assert.equal(cart.currency_code, regions[country].currency_code)
    assert.deepEqual(s.saved, ["cart_new"])
    assert.deepEqual(s.tags, ["carts-fixture"])
  })

test("a product without a price in one country is refused only there, without leaving a cart behind", async () => {
  for (const missing of [null, undefined, NaN]) {
    const price = (currency) => (currency === "gbp" ? missing : 12)
    const refused = shop({ price })
    await assert.rejects(refused.add("gb"), /not available in this country/)
    assert.deepEqual(refused.saved, [])
    const sold = shop({ price })
    await sold.add("au")
    assert.deepEqual(sold.saved, ["cart_new"])
  }
  const free = shop({ price: () => 0 })
  await free.add("us")
  assert.deepEqual(free.saved, ["cart_new"])
})

test("a refused or unanswered first item is never sent twice and saves no cart", async () => {
  for (const message of ["Some variant does not have the required inventory", "do not exist or belong to a product that is not published", "socket hang up"]) {
    const s = shop({ fail: Error(message) })
    await assert.rejects(s.add("au"), new RegExp(message))
    assert.equal(s.calls.length, 1)
    assert.deepEqual(s.saved, [])
  }
  const nowhere = shop({ region: () => null })
  await assert.rejects(nowhere.add("us"), /Region not found/)
  assert.equal(nowhere.calls.length, 0)
})

function catalogue(rows) {
  const priced = [], detailed = []
  const api = load("lib/data/discovery.ts", {
    "server-only": {},
    react: { cache: (fn) => fn },
    "@lib/util/guest-render": { GUEST_CACHE_TAG: "guest-catalog" },
    "./products": { listProducts: async (input) => {
      priced.push(input)
      const products = rows.current.filter((row) => row.status === "published").map((row) => ({
        id: row.id, status: row.status, updated_at: row.updated_at,
        variants: [{ id: "variant_" + row.id, inventory_quantity: row.stock,
          calculated_price: row.prices[input.countryCode] == null ? null : { calculated_amount: row.prices[input.countryCode], currency_code: regions[input.countryCode].currency_code } }],
      }))
      return { response: { products, count: products.length }, nextPage: null }
    } },
    "@lib/config": { sdk: { client: { fetch: async (url, options) => {
      detailed.push(plain(options))
      const products = rows.details.map(({ id, title, status = "published" }) => ({ id, title, handle: id, status,
        variants: [{ id: "variant_" + id, options: [{ value: "50 ml" }] }] }))
      return { products, count: products.length }
    } } } },
  })
  return { read: api.getDiscoveryCatalog, priced, detailed }
}
const row = (id, changes = {}) => ({ id, status: "published", updated_at: "2026-12-01", stock: 5, prices: { us: 10, gb: 8, au: 15 }, ...changes })

test("the shared details carry no price, stock, region or visitor data and are the same read for every country", async () => {
  const c = catalogue({ current: [row("a", { prices: { us: 10, au: 15 } })], details: [{ id: "a", title: "Cream" }] })
  const amounts = {}
  for (const country of ["us", "gb", "au"]) {
    const [product] = await c.read(country)
    assert.equal(product.title, "Cream")
    assert.equal(product.variants[0].inventory_quantity, 5)
    assert.deepEqual(plain(product.variants[0].options), [{ value: "50 ml" }])
    const price = product.variants[0].calculated_price
    amounts[country] = price && [price.calculated_amount, price.currency_code]
  }
  assert.deepEqual(amounts, { us: [10, "usd"], gb: null, au: [15, "aud"] })
  assert.deepEqual(c.priced.map((input) => input.countryCode), ["us", "gb", "au"])
  assert.deepEqual(c.detailed[0], c.detailed[1])
  assert.deepEqual(c.detailed[0], c.detailed[2])
  const [{ query, headers, next, cache }] = c.detailed
  assert.doesNotMatch(JSON.stringify(query), /price|inventory|backorder|region|country/)
  assert.deepEqual(Object.keys(headers), ["x-catalog-version"])
  assert.equal(cache, "force-cache")
  assert.ok(next.revalidate <= 300)
})

test("price and stock changes reuse the details; edited, new and removed products do not", async () => {
  const rows = { current: [row("a"), row("b")], details: [{ id: "a", title: "A" }, { id: "b", title: "B" }] }
  const c = catalogue(rows)
  const version = async () => {
    const products = await c.read("au")
    return [c.detailed.at(-1).headers["x-catalog-version"], products]
  }
  const [first] = await version()
  rows.current = [row("a", { stock: 0, prices: { au: 99 } }), row("b")]
  const [same, changed] = await version()
  assert.equal(same, first)
  assert.equal(changed[0].variants[0].inventory_quantity, 0)
  assert.equal(changed[0].variants[0].calculated_price.calculated_amount, 99)
  const seen = new Set([first])
  for (const current of [
    [row("a", { updated_at: "2026-12-02" }), row("b")],
    [row("a"), row("b"), row("c")],
    [row("a")],
  ]) {
    rows.current = current
    seen.add((await version())[0])
  }
  assert.equal(seen.size, 4)
})

test("a product unpublished in either read is left out", async () => {
  const rows = { current: [row("a", { status: "draft" }), row("b"), row("c")],
    details: [{ id: "a", title: "A" }, { id: "b", title: "B" }, { id: "c", title: "C", status: "draft" }] }
  assert.deepEqual((await catalogue(rows).read("us")).map(({ id }) => id).join(), "b")
})
