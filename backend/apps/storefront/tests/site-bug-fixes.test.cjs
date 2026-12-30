const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
const plain = (value) => JSON.parse(JSON.stringify(value))
const jsx = (type, props) => ({ type, props })
function load(file, mocks = {}) {
  const module = { exports: {} }
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText,
    { module, exports: module.exports, process, URL, Response, console: { log() {}, error() {} }, fetch: (...args) => mocks.fetch(...args),
      require(name) {
        if (name === "server-only") return {}
        if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
        if (name in mocks) return mocks[name]
        throw Error("Unexpected import " + name)
      } }
  )
  return module.exports
}
const text = (node) =>
  node == null || typeof node === "boolean" ? "" : typeof node !== "object" ? String(node) : Array.isArray(node) ? node.map(text).join("") : text(node.props?.children)

const sunCare = load("lib/util/sun-care.ts")
const brands = load("lib/util/display-brand.ts")
const ranking = load("lib/util/search-rank.ts", { "./display-brand": brands, "./sun-care": sunCare })
const money = load("lib/util/money.ts", { "./isEmpty": load("lib/util/isEmpty.ts") })

test("source shops are never shown as a brand; the brand comes from the product name", () => {
  const brand = (title, stored) => brands.displayBrand({ title, metadata: { brand: stored } })
  assert.equal(brand("[Beauty of Joseon] Light On Serum", "Seoulia"), "Beauty of Joseon")
  assert.equal(brand("Rohto Hada Labo Gokujyun Hyaluronic Lotion", "AsiaBeautyMall"), "Hada Labo")
  assert.equal(brand("Obagi by Obagi Nu-Derm Clear Fx 2 oz", "EasyOptionXY"), "Obagi")
  assert.equal(brand("AESTURA Atobarrier365 Cream", "Korean OTC"), "AESTURA")
  assert.equal(brand("Unknown Cream", "Seoulia"), null)
  assert.equal(brand("CeraVe Cleanser", " CeraVe "), "CeraVe")
  assert.equal(brands.displayBrand({ title: "x", metadata: null }), null)
})

test("search puts products named after the search before passing mentions", () => {
  const rows = ["Age Toner", "Retinol Oil", "Watery Sun Cream SPF 50+", "Face Sunscreen Lotion", "Lip Balm SPF 50+"].map((title) => ({ title }))
  assert.deepEqual(plain(ranking.rankProducts(rows, "sunscreens").map(({ title }) => title)),
    ["Watery Sun Cream SPF 50+", "Face Sunscreen Lotion", "Age Toner", "Retinol Oil", "Lip Balm SPF 50+"])
  const cleansers = [{ title: "Acne Foaming Wash" }, { title: "CeraVe Foaming Facial Cleanser" }, { title: "Gel", metadata: { brand: "CeraVe" }, categories: [{ name: "Cleansers" }] }]
  assert.deepEqual(plain(ranking.rankProducts(cleansers, "cerave cleanser").map(({ title }) => title)),
    ["CeraVe Foaming Facial Cleanser", "Gel", "Acne Foaming Wash"])
})

test("search orders all matches before paging and reads full cards for one page only", async () => {
  const calls = []
  const all = Array.from({ length: 30 }, (_, i) => ({ id: "p" + i, title: i === 29 ? "Azelaic Serum" : "Cream " + i }))
  const { searchProducts } = load("lib/data/search.ts", {
    "@lib/util/search-rank": ranking, "@lib/util/sun-care": sunCare,
    "./products": { listProducts: async (args) => {
      calls.push(plain(args))
      const { id, limit } = args.queryParams
      if (id) return { response: { products: all.filter((row) => id.includes(row.id)), count: id.length }, nextPage: null }
      const start = (args.pageParam - 1) * 20
      assert.equal(limit, 200)
      return { response: { products: all.slice(start, start + 20), count: 30 }, nextPage: start ? null : 2 }
    } },
  })
  const first = await searchProducts("au", "azelaic", 1)
  assert.equal(first.count, 30)
  assert.equal(first.totalPages, 3)
  assert.equal(first.products[0].id, "p29")
  assert.equal(first.products.length, 12)
  assert.deepEqual(calls.map((call) => call.countryCode), ["au", "au", "au"])
  assert.equal(calls[2].queryParams.id.length, 12)
  assert.equal((await searchProducts("au", "azelaic", 3)).products.length, 6)
})

test("sunscreen names include sun creams but not other products with an SPF", () => {
  for (const name of ["TOCOBO Bio Watery Sun Cream SPF 50+", "Abib Quick Sunstick", "Biore UV Aqua Rich Watery Essence SPF 50+", "Unseen Sunscreen SPF 40"]) assert.ok(sunCare.sunscreenName.test(name), name)
  for (const name of ["Kojic Acid Lip Balm SPF 50+", "Cicaplast Baume B5+ Repair Balm SPF50", "Sunday Cream", "Vitamin C Serum"]) assert.ok(!sunCare.sunscreenName.test(name), name)
})

test("shipping is only shown as an amount once a delivery method exists", () => {
  const Totals = load("modules/common/components/cart-totals/index.tsx", { "@lib/util/money": money, react: {} }).default
  const totals = { currency_code: "usd", total: 40, item_subtotal: 40, shipping_subtotal: 0 }
  const pending = text(Totals({ totals, shippingPending: true }))
  assert.match(pending, /ShippingCalculated at checkout/)
  assert.match(pending, /Total before shipping\$40\.00/)
  const chosen = text(Totals({ totals }))
  assert.match(chosen, /Shipping\$0\.00/)
  assert.ok(!chosen.includes("before shipping"))
})

test("Australian prices say A$", () => assert.equal(money.convertToLocale({ amount: 27.19, currency_code: "aud" }), "A$27.19"))

test("menus leave out empty categories and show everything when that is unknown", () => {
  const { populatedConcernLinks, skinConcernLinks } = load("lib/util/storefront-navigation.ts")
  assert.equal(populatedConcernLinks(null).length, skinConcernLinks.length)
  assert.deepEqual(plain(populatedConcernLinks(["acne", "lip-&-eye-care"]).map(([name]) => name)), ["Acne/Texture", "Lip & Eye Care"])
})

const populatedWith = (fetch) => load("lib/data/populated-categories.ts", {
  react: { cache: (fn) => fn }, "@lib/config": { sdk: { client: { fetch } } },
  "@lib/util/guest-render": { GUEST_CACHE_TAG: "guest-catalog" }, "./regions": { getRegion: async () => ({ id: "reg" }) },
}).listPopulatedCategories
test("populated categories read every page, and any doubt means unknown", async () => {
  const offsets = []
  assert.deepEqual(plain(await populatedWith(async (_url, { query }) => {
    offsets.push(query.offset)
    return { count: 201, products: [{ id: "p" + query.offset, categories: [{ handle: query.offset ? "aging" : "acne" }] }] }
  })("us")), ["acne", "aging"])
  assert.deepEqual(offsets, [0, 200])
  assert.equal(await populatedWith(async () => { throw Error("offline") })("us"), null)
  assert.equal(await populatedWith(async () => ({ count: 1, products: [{ id: "p" }] }))("us"), null)
  assert.equal(await populatedWith(async () => ({ count: 0, products: [] }))("us"), null)
})

test("changing country moves the cart first and keeps stored catalogue reads", async () => {
  const calls = []
  const { updateRegion } = load("lib/data/cart.ts", {
    "@lib/config": {}, "@lib/util/medusa-error": {}, "@medusajs/types": {}, "@lib/data/locale-actions": {},
    "next/cache": { revalidateTag: (tag) => calls.push(["purge", tag]) },
    "next/navigation": { redirect: (to) => calls.push(["open", to]) },
    "./cookies": { getCacheTag: async (tag) => tag }, "./regions": { getRegion: async () => ({ id: "reg" }) },
    "./cart-region": { synchronizeCartRegion: async (country) => { calls.push(["cart", country]); return { status: "unavailable" } } },
  })
  await updateRegion("gb", "/store")
  assert.deepEqual(plain(calls), [["cart", "gb"], ["open", "/gb/store"]])
})

test("the review that names another company is not published", async () => {
  const keep = { id: "ours", customer_name: "A", rating: 5, review: "Good" }
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ||= "http://localhost:9"
  process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ||= "pk_test"
  const { GET } = load("app/api/testimonials/route.ts", {
    "next/server": { NextResponse: Response },
    fetch: async () => Response.json({ testimonials: [keep, { ...keep, id: "01M3504FM3ZWTTS5HPPMRAG7CQ" }] }),
  })
  assert.deepEqual((await (await GET()).json()).testimonials.map(({ id }) => id), ["ours"])
})

test("the shipping policy makes no next-day or worldwide promise", () => {
  const policy = fs.readFileSync(path.join(root, "app/[countryCode]/(main)/shipping-policy/page.tsx"), "utf8")
  assert.ok(!/next.day|any address in the world|international/i.test(policy))
  assert.match(policy, /takes 15-20 days\./)
  for (const country of ["United States", "United Kingdom", "Australia"]) assert.ok(policy.includes(country))
})
