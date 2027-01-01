// Shared pages may be cached. Anything belonging to one shopper must never be.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { createRequire } = require("node:module")
const { NextRequest } = require("next/server")

const root = path.resolve(__dirname, "../src")
const read = file => fs.readFileSync(path.join(root, file), "utf8")
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(read(file), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, resolveJsonModule: true },
  }).outputText
  vm.runInNewContext(code, {
    module, exports: module.exports, console, URL, URLSearchParams, Headers, AbortSignal, Buffer, Uint8Array,
    process: { env: {} }, crypto: require("node:crypto").webcrypto,
    require: name => Object.hasOwn(mocks, name) ? mocks[name] : createRequire(path.join(root, file))(name),
    ...globals,
  })
  return module.exports
}
const guestPages = load("lib/util/guest-pages.ts", { "./canonical-url": load("lib/util/canonical-url.ts") })
const { middleware } = load("middleware.ts", { "@lib/util/catalog-read": load("lib/util/catalog-read.ts"), "@lib/util/guest-pages": guestPages }, {
  fetch: async url => Response.json(new URL(url).pathname === "/store/regions"
    ? { regions: ["us", "gb", "au"].map(c => ({ id: c, countries: [{ iso_2: c }] })) }
    : { products: [{ id: "p" }], count: 1 }),
})
const visit = async (url, { cookie, method = "GET" } = {}) => {
  const response = await middleware(new NextRequest("https://www.koveatouch.com" + url, { method, headers: cookie ? { cookie } : {} }))
  const rewrite = response.headers.get("x-middleware-rewrite")
  return { status: response.status, cached: rewrite ? new URL(rewrite).pathname : null }
}

test("first-time visitors get the shared page of their own market", async () => {
  for (const country of ["us", "gb", "au"]) {
    for (const page of ["", "/store", "/products/cleanser", "/collections/skin-care", "/categories/hair-loss/care", "/about", "/faq", "/how-to-order", "/blog", "/blog/skin-care-guide"]) {
      assert.equal((await visit(`/${country}${page}`)).cached, `/guest/${country}${page}`)
    }
  }
  assert.equal((await visit("/us/store?utm_source=bing&gclid=x")).cached, "/guest/us/store")
})
test("cart, checkout, account, login, order and search pages are never shared", async () => {
  for (const page of ["cart", "checkout", "checkout/received", "account", "account/orders", "order/x/confirmed", "search", "track-order"]) {
    assert.equal((await visit(`/us/${page}`)).cached, null, page)
  }
})
test("a shopper with a cart, login or language choice is never given a shared page", async () => {
  for (const cookie of ["_medusa_cart_id=cart_1", "_medusa_jwt=token", "_medusa_locale=en-GB"]) {
    for (const page of ["", "/store", "/products/cleanser"]) {
      assert.equal((await visit(`/us${page}`, { cookie })).cached, null, `${cookie} ${page}`)
    }
  }
  assert.equal((await visit("/us/store", { cookie: "_medusa_cache_id=x" })).cached, "/guest/us/store")
})
test("filters, sorting, paging, variants and form posts are always rendered live", async () => {
  for (const url of ["/us/blog?page=2", "/us/store?page=2&sortBy=price_asc", "/us/store?page=2&brand=CeraVe", "/us/store?page=2&page=3", "/us/store?page=0", "/us/store?page=1000", "/us/store?page=x", "/us/faq?page=2", "/us/store?sortBy=price_asc", "/us/store?category=acne", "/us/products/cleanser?v_id=variant_1"]) {
    assert.equal((await visit(url)).cached, null, url)
  }
  assert.equal((await visit("/us/products/cleanser", { method: "POST" })).cached, null)
})
test("shared pages are rebuilt at most every ten minutes, and no read shortens that", async () => {
  const { GUEST_CACHE_SECONDS } = load("lib/util/guest-render.ts", { react: { cache: run => run } })
  assert.equal(GUEST_CACHE_SECONDS, 600)
  const files = fs.readdirSync(path.join(root, "app/guest"), { recursive: true }).filter(file => /(page|layout)\.tsx$/.test(file))
  const values = files.flatMap(file => [...read(`app/guest/${file}`).matchAll(/^export const revalidate = (\d+)$/gm)].map(match => Number(match[1])))
  assert.ok(values.length > 15)
  for (const value of values) assert.equal(value, GUEST_CACHE_SECONDS)
  for (const file of files.filter(file => file.endsWith("page.tsx"))) assert.match(read(`app/guest/${file}`), /^export const revalidate = 600$/m, file)

  const reads = async guest => {
    const sent = []
    class Medusa { client = { fetch: async (url, init) => { sent.push(init); return {} } } }
    const { sdk } = load("lib/config.ts", {
      "@medusajs/js-sdk": { __esModule: true, default: Medusa },
      "@lib/util/get-locale-header": { getLocaleHeader: async () => ({ "x-medusa-locale": null }) },
      "@lib/util/guest-render": { GUEST_CACHE_SECONDS, GUEST_CACHE_TAG: "g", isGuestRender: () => guest },
      "@lib/util/request-lane": { requestLane: async () => undefined },
      "@lib/util/catalog-read": load("lib/util/catalog-read.ts"),
      react: { cache: run => run },
    }, { structuredClone })
    await sdk.client.fetch("/store/regions", { cache: "force-cache", next: { revalidate: 60, tags: ["regions"] } })
    await sdk.client.fetch("/store/products", { cache: "no-store" })
    return sent
  }
  const [regions, products] = await reads(true)
  assert.equal(regions.next.revalidate, 600)
  assert.deepEqual([...regions.next.tags], ["regions"])
  assert.equal(products.next.revalidate, 600)
  const [live, liveProducts] = await reads(false)
  assert.equal(live.next.revalidate, 60)
  assert.equal(liveProducts.cache, "no-store")
})
test("later store and category pages are shared under their own number", async () => {
  assert.equal((await visit("/us/store?page=2")).cached, "/guest/us/list-page/2/store")
  assert.equal((await visit("/gb/categories/hair-loss/care?page=12&utm_source=bing")).cached, "/guest/gb/list-page/12/categories/hair-loss/care")
  assert.equal((await visit("/us/store?page=2", { cookie: "_medusa_cart_id=cart_1" })).cached, null)
  assert.equal(guestPages.publicPath("/guest/gb/list-page/12/categories/hair-loss/care"), "/gb/categories/hair-loss/care")
  assert.equal((await visit("/us/list-page/2/store")).cached, null)
})
test("the internal address is not reachable and never appears in links", async () => {
  assert.equal((await visit("/guest/us")).status, 404)
  assert.equal(guestPages.publicPath("/guest/au/store"), "/au/store")
  assert.equal(guestPages.publicPath("/au/store"), "/au/store")
})
test("cart, customer, order and shipping reads are never stored", async () => {
  const calls = []
  const mocks = {
    "@lib/config": { sdk: { client: { fetch: async (url, options) => { calls.push({ url, options }); return { cart: {}, customer: {}, order: {}, orders: [], shipping_options: [] } } } } },
    "@lib/util/medusa-error": { __esModule: true, default: error => { throw error } },
    "next/cache": {}, "next/navigation": {}, "./regions": {}, "./locale-actions": {}, "./checkout": {},
    "./cookies": {
      getAuthHeaders: async () => ({ authorization: "Bearer t" }), getCacheOptions: async () => ({ tags: ["x"] }),
      getCacheTag: async () => "x", getCartId: async () => "cart_1",
    },
  }
  const any = new Proxy({}, { get: (_, key) => key === "__esModule" ? true : () => ({}) })
  const open = file => load(file, new Proxy(mocks, {
    getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }), get: (known, name) => known[name] ?? any,
  }))
  await open("lib/data/cart.ts").retrieveCart()
  await open("lib/data/cart.ts").listCartOptions()
  await open("lib/data/customer.ts").retrieveCustomer()
  await open("lib/data/orders.ts").retrieveOrder("order_1")
  await open("lib/data/orders.ts").listOrders()
  await open("lib/data/fulfillment.ts").listCartShippingMethods("cart_1")
  assert.equal(calls.length, 6)
  for (const { url, options } of calls) assert.equal(options.cache, "no-store", url)
})
test("the refresh endpoint needs its secret", async () => {
  const run = async (secret, header) => {
    const cleared = []
    const { POST } = load("app/api/revalidate/route.ts", {
      "next/cache": { revalidateTag: tag => cleared.push(tag), revalidatePath: p => cleared.push(p) },
      "@lib/util/guest-render": { GUEST_CACHE_TAG: "guest-catalog" },
    }, { process: { env: { REVALIDATE_SECRET: secret } }, Response, Headers, TextEncoder })
    const result = await POST(new NextRequest("https://www.koveatouch.com/api/revalidate", { method: "POST", headers: header ? { authorization: header } : {} }))
    return { status: result.status, cleared: cleared.length }
  }
  const secret = "a-long-test-secret-value"
  assert.equal((await run(secret, `Bearer ${secret}`)).status, 200)
  assert.ok((await run(secret, `Bearer ${secret}`)).cleared > 0)
  for (const [configured, sent] of [[secret, null], [secret, "Bearer wrong"], [undefined, "Bearer "], ["short", "Bearer short"]]) {
    const result = await run(configured, sent)
    assert.notEqual(result.status, 200)
    assert.equal(result.cleared, 0)
  }
})
test("Cloudinary pictures are requested at the needed width in a modern format", () => {
  const { optimizedImage } = load("lib/util/image-loader.ts")
  const url = "https://res.cloudinary.com/demo/image/upload/v1/a.jpg"
  assert.match(optimizedImage(url, 640), /\/upload\/[^/]*f_auto,q_auto[^/]*w_640\//)
  assert.equal(optimizedImage("https://example.com/a.jpg", 640), "https://example.com/a.jpg")
})
