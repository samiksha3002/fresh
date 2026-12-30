// Page traffic waits for free places; carts, checkout and sign-in never do.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { NextRequest } = require("next/server")

const root = path.resolve(__dirname, "../src")
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, {
    module, exports: module.exports, AbortSignal, structuredClone, Date, Promise, Map, Set, JSON, Math, URL, URLSearchParams, Headers,
    crypto: globalThis.crypto, setTimeout, clearTimeout, console, process: { env: {} }, ...globals,
    require: (name) => {
      if (Object.hasOwn(mocks, name)) return mocks[name]
      if (name.startsWith(".")) return load(path.join(path.dirname(file), name + ".ts"), mocks, globals)
      return require(name)
    },
  })
  return module.exports
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
// A backend read that stays open until the test answers it.
function held() {
  const open = []
  const task = () => new Promise((resolve, reject) => open.push({ resolve, reject }))
  return { open, task }
}

test("a burst waits in line instead of reaching the backend together, and everyone is served", async () => {
  const { inLane } = load("lib/util/catalog-read.ts")
  const { open, task } = held()
  const all = Array.from({ length: 50 }, () => inLane("public", task))
  await settle()
  assert.equal(open.length, 2)
  let answered = 0
  while (answered < 50) {
    open[answered++].resolve("ok")
    await settle()
    assert.ok(open.length - answered <= 3, "never more than three at once")
  }
  assert.deepEqual([...new Set(await Promise.all(all))], ["ok"])
})

test("the line is limited in length and in time", async () => {
  const { inLane } = load("lib/util/catalog-read.ts", {}, { setTimeout: (run) => setTimeout(run, 60) })
  const { open, task } = held()
  const all = Array.from({ length: 160 }, () => inLane("public", task).catch((error) => error.name))
  assert.deepEqual([await all[159], open.length], ["StoreBusy", 2])
  assert.deepEqual([...new Set(await Promise.all(all.slice(2)))], ["StoreBusy"])
  assert.equal(open.length, 2, "a visitor who gave up is never sent to the backend")
  open.forEach((read) => read.resolve("ok"))
  await Promise.all(all)
  const next = inLane("public", async () => "works again")
  assert.equal(await next, "works again")
})

test("a struggling backend gets fewer requests, down to one, and places return when it recovers", async () => {
  let now = 1000
  const clock = { now: () => now }
  const { inLane } = load("lib/util/catalog-read.ts", {}, { Date: clock })
  const step = async (outcome, took) => {
    const { open, task } = held()
    const all = Array.from({ length: 20 }, () => inLane("public", task).catch(() => {}))
    await settle()
    const together = open.length
    now += took
    for (let i = 0; i < 20; i++) {
      outcome(open[i])
      await settle()
    }
    await Promise.all(all)
    return together
  }
  assert.equal(await step((read) => read.resolve(), 2000), 2)
  await step((read) => read.reject(Object.assign(new Error(), { status: 503 })), 4000)
  await step((read) => read.reject(Object.assign(new Error(), { name: "TimeoutError" })), 10000)
  assert.equal(await step((read) => { now += 50; read.resolve() }, 50), 1)
  await step((read) => { now += 50; read.resolve() }, 50)
  assert.ok((await step((read) => { now += 50; read.resolve() }, 50)) === 3)
  // A missing product is an answer, not a sign of trouble.
  const before = await step((read) => { now += 50; read.reject(Object.assign(new Error(), { status: 404 })) }, 50)
  assert.ok((await step((read) => read.resolve(), 50)) >= before)
})

test("shoppers have their own places while crawlers fill theirs", async () => {
  const { inLane } = load("lib/util/catalog-read.ts")
  const { task } = held()
  for (let i = 0; i < 100; i++) inLane("public", task).catch(() => {})
  assert.equal(await inLane("shopper", async () => "served"), "served")
})

function client(lane, guest = lane === "public") {
  const catalogRead = load("lib/util/catalog-read.ts")
  const calls = []
  let render = new Map()
  const { sdk } = load("lib/config.ts", {
    "@lib/util/catalog-read": catalogRead,
    "@lib/util/get-locale-header": { getLocaleHeader: async () => ({}) },
    "@lib/util/guest-render": { GUEST_CACHE_SECONDS: 60, GUEST_CACHE_TAG: "g", isGuestRender: () => guest },
    "@lib/util/request-lane": { requestLane: async () => lane },
    react: { cache: () => () => render },
    "@medusajs/js-sdk": { __esModule: true, default: class { client = { fetch: (url, init) =>
      new Promise((resolve) => calls.push({ url, init, resolve })) } } },
  })
  return { calls, read: sdk.client.fetch, newPage: () => { render = new Map() } }
}

test("cart, checkout, sign-in, account and order requests are sent at once however long the line is", async () => {
  for (const lane of ["public", "shopper"]) {
    const { calls, read, newPage } = client(lane)
    for (let i = 0; i < 40; i++) { newPage(); read(`/store/products?handle=p${i}`).catch(() => {}) }
    await settle()
    const waiting = calls.length
    assert.ok(waiting <= 8)
    const urgent = [
      ["/store/carts/c", "GET"], ["/store/carts", "POST"], ["/store/carts/c/line-items", "POST"], ["/store/carts/c", "POST"],
      ["/store/customers/me", "GET"], ["/auth/customer/emailpass", "POST"], ["/store/orders/o", "GET"],
      ["/store/shipping-options", "GET"], ["/store/pay-later/quote", "POST"], ["/store/payment-collections", "POST"],
    ]
    for (const [url, method] of urgent) read(url, { method }).catch(() => {})
    await settle()
    assert.deepEqual(calls.slice(waiting).map(({ url }) => url), urgent.map(([url]) => url))
  }
})

test("catalogue reads of the cart, checkout and account pages are not held back either", async () => {
  const { calls, read, newPage } = client(undefined, false)
  for (let i = 0; i < 40; i++) { newPage(); read(`/store/products?handle=p${i}`).catch(() => {}) }
  await settle()
  assert.equal(calls.length, 40)
})

test("shared pages opened together ask for the same thing once; shoppers' reads are never shared", async () => {
  const guest = client("public")
  const answers = Array.from({ length: 30 }, () => { guest.newPage(); return guest.read("/store/regions") })
  await settle()
  assert.equal(guest.calls.length, 1)
  guest.calls[0].resolve({ regions: [{ id: "r" }] })
  const [first, second] = await Promise.all(answers)
  first.regions[0].id = "changed"
  assert.equal(second.regions[0].id, "r")
  guest.newPage()
  guest.read("/store/regions").catch(() => {})
  await settle()
  assert.equal(guest.calls.length, 2, "a finished answer is not kept")

  const shopper = client("shopper")
  for (let i = 0; i < 3; i++) { shopper.newPage(); shopper.read("/store/products", { headers: { authorization: `Bearer ${i}` } }).catch(() => {}) }
  await settle()
  assert.equal(shopper.calls.length, 3)
})

test("the middleware marks browsing only, by visitor, and a visitor cannot choose the mark", async () => {
  const { NextResponse } = require("next/server")
  const { middleware } = load("middleware.ts", {
    "@lib/util/catalog-read": load("lib/util/catalog-read.ts"),
    "@lib/util/guest-pages": load("lib/util/guest-pages.ts"),
    "next/server": { NextResponse },
  })
  const lane = async (url, { cookie = "", method = "GET", headers = {} } = {}) => {
    const response = await middleware(new NextRequest("https://www.koveatouch.com" + url, { method, headers: { cookie, ...headers } }))
    return response.headers.get("x-middleware-request-x-kovea-lane")
  }
  const cart = "_medusa_cart_id=c"
  assert.equal(await lane("/au/search?q=serum"), "public")
  assert.equal(await lane("/us/store?sortBy=price_asc"), "public")
  assert.equal(await lane("/gb/store", { cookie: cart }), "shopper")
  assert.equal(await lane("/gb/store", { cookie: "_medusa_jwt=t" }), "shopper")
  for (const page of ["/au/cart", "/au/checkout", "/us/checkout/received", "/gb/account", "/gb/account/orders", "/us/order/o/confirmed", "/au/track-order"])
    for (const cookie of ["", cart]) assert.equal(await lane(page, { cookie, headers: { "x-kovea-lane": "public" } }), null, page)
  assert.equal(await lane("/au/store", { cookie: cart, method: "POST" }), null)
  assert.equal(await lane("/gb/store", { cookie: cart, headers: { "x-kovea-lane": "nonsense" } }), "shopper")
})
