const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")

function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, {
    module, exports: module.exports, console, URL, AbortSignal, Date, Promise, process, setTimeout, clearTimeout, ...globals,
    require: (key) => (Object.hasOwn(mocks, key) ? mocks[key] : require(key)),
  })
  return module.exports
}
const marker = load("lib/util/adding-marker.ts")
const plain = (value) => JSON.parse(JSON.stringify(value))

// Timers and the clock jump ahead, so waiting for a slow store takes no time.
function quick() {
  let now = 0
  return { Date: { now: () => now }, setTimeout: (run, ms = 0) => { now += ms; setImmediate(run) } }
}
function client(fetch, globals = {}) {
  const document = { cookie: "" }
  let snapshot
  const api = load("lib/util/add-to-cart.ts", {
    react: { useSyncExternalStore: (_subscribe, get) => { snapshot = get; return get() } },
    "./adding-marker": marker,
  }, { fetch, document, ...globals })
  api.useCartActivity()
  return { api, document, state: () => plain(snapshot()) }
}
const ok = (quantity) => ({ ok: true, json: async () => ({ cart: { items: [{ quantity }] } }) })
const item = { variantId: "variant_1", quantity: 2, countryCode: "au" }

test("the count changes at once, before the store answers, and then keeps the saved number", async () => {
  let answer
  const f = client(() => new Promise((resolve) => { answer = resolve }))
  const adding = f.api.addToCart(item)
  assert.deepEqual(f.state(), { pending: 2, saved: null })
  assert.match(f.document.cookie, /^_kovea_adding=adding\.0; path=\/; max-age=30/)
  await new Promise((resolve) => setTimeout(resolve))
  answer(ok(2))
  await adding
  assert.deepEqual(f.state(), { pending: 0, saved: 2 })
  assert.equal(f.api.recentlyAdded(["variant_1"]), true)
  assert.equal(f.api.recentlyAdded(["variant_2"]), false)
})

test("a failed add puts the count back and reports the error; the next add still works", async () => {
  const answers = [{ ok: false }, { ok: true, json: async () => ({ count: 0 }) }, ok(2)]
  const f = client(async () => answers.shift())
  await assert.rejects(f.api.addToCart(item), /^Error: Not added, please try again\.$/)
  assert.deepEqual(f.state(), { pending: 0, saved: null })
  await f.api.addToCart(item)
  assert.deepEqual(f.state(), { pending: 0, saved: 2 })
})

// lost: the store's answer never arrives. counts: what the cart holds each time it is read (null: unreadable).
async function trouble({ lost = true, before = 0, counts }) {
  const posts = [], reads = []
  const f = client(async (_url, options) => {
    if (options.method === "POST") {
      posts.push(options.body)
      if (lost) throw new TypeError("Failed to fetch")
      return { ok: false }
    }
    const count = counts[Math.min(reads.length, counts.length - 1)]
    reads.push(count)
    return count === null ? { ok: false } : { ok: true, json: async () => ({ count }) }
  }, quick())
  f.api.setRenderedCount(before)
  const result = await f.api.addToCart(item).then((cart) => ({ cart }), (error) => ({ message: f.api.addProblem(error) }))
  assert.equal(posts.length, 1, "the item must never be sent twice")
  return { ...result, reads: reads.length, state: f.state(), marker: f.document.cookie, recent: f.api.recentlyAdded(["variant_1"]) }
}
const NOT_ADDED = "Not added, please try again."
const UNSURE = "We couldn't confirm this. Please check your cart before trying again."

for (const lost of [true, false]) for (const before of [0, 3]) {
  const label = `${lost ? "lost answer" : "refusal"}, ${before ? "existing cart" : "first item"}`
  test(`${label}: an item found in the cart is reported as added`, async () => {
    const r = await trouble({ lost, before, counts: [before + 2] })
    assert.equal(r.cart, null)
    assert.deepEqual(r.state, { pending: 0, saved: before + 2 })
    assert.equal(r.recent, true)
    assert.match(r.marker, /max-age=0/)
  })
  test(`${label}: an unchanged cart means not added`, async () => {
    const r = await trouble({ lost, before, counts: [before] })
    assert.equal(r.message, NOT_ADDED)
    assert.equal(r.state.pending, 0)
    assert.ok(lost ? r.reads > 5 : r.reads === 1)
  })
  test(`${label}: an unreadable cart or another number is not confirmed`, async () => {
    for (const count of [null, before + 1, before + 5]) {
      const r = await trouble({ lost, before, counts: [count] })
      assert.equal(r.message, UNSURE)
      assert.equal(r.recent, false)
      assert.match(r.marker, /max-age=0/)
    }
  })
}
test("a store that is still saving when the answer is lost is given time", async () => {
  const r = await trouble({ before: 1, counts: [1, null, 1, 3] })
  assert.equal(r.cart, null)
  assert.equal(r.state.saved, 3)
})
test("anything unexpected is shown as not confirmed", () => {
  const { api } = client(async () => null)
  for (const error of [undefined, new Error("x"), "text"]) assert.equal(api.addProblem(error), UNSURE)
})

test("two quick adds are sent one after the other and survive leaving the page", async () => {
  let running = 0, most = 0
  const calls = []
  const f = client(async (url, options) => {
    calls.push([url, options.method, options.keepalive])
    most = Math.max(most, ++running)
    await new Promise((resolve) => setTimeout(resolve, 5))
    running--
    return ok(calls.length * 2)
  })
  const both = [f.api.addToCart(item), f.api.addToCart(item)]
  assert.equal(f.state().pending, 4)
  await Promise.all(both)
  assert.equal(most, 1)
  assert.deepEqual(calls, [["/api/cart", "POST", true], ["/api/cart", "POST", true]])
  assert.deepEqual(f.state(), { pending: 0, saved: 4 })
})

test("the marker only counts until the cart holds more than before", () => {
  assert.equal(marker.readAdding("adding.0", 0), "adding")
  assert.equal(marker.readAdding("adding.2", 2), "adding")
  assert.equal(marker.readAdding("adding.2", 3), null)
  assert.equal(marker.readAdding("failed", 0), "failed")
  for (const value of [undefined, "", "adding.x", "<script>"]) assert.equal(marker.readAdding(value, 0), null)
})

function endpoint(addToCart, retrieveCart = async () => null, cartId = undefined, cookie) {
  const written = []
  const api = load("app/api/cart/route.ts", {
    "@lib/data/cart": { addToCart, retrieveCart },
    "@lib/data/cookies": { getCartId: async () => cartId },
    "@lib/util/adding-marker": marker,
    "next/headers": { cookies: async () => ({ get: () => cookie && { value: cookie }, set: (...a) => written.push(a.slice(0, 2)), delete: (k) => written.push([k]) }) },
    "next/server": { NextResponse: { json: (data, init) => ({ data, status: init.status, headers: init.headers }) } },
  })
  const post = (body, origin = "https://shop.test") => api.POST({ headers: new Headers({ origin, host: "shop.test" }), json: async () => body })
  return { api, post, written }
}

test("the endpoint adds valid items only, for this site only, and is never cached", async () => {
  const calls = []
  const f = endpoint(async (input) => { calls.push(plain(input)); return { id: "cart_1" } })
  assert.equal((await f.post(item, "https://other.test")).status, 403)
  for (const bad of [null, { ...item, variantId: "x" }, { ...item, quantity: 0 }, { ...item, quantity: 1.5 }, { ...item, countryCode: "fr" }])
    assert.equal((await f.post(bad)).status, 400)
  assert.deepEqual(calls, [])
  const response = await f.post(item)
  assert.equal(response.status, 200)
  assert.equal(response.headers["Cache-Control"], "private, no-store")
  assert.deepEqual(calls, [item])
  assert.deepEqual(plain(f.written), [["_kovea_adding"]])
})

test("a refused item is remembered for the cart page without exposing backend details", async () => {
  const f = endpoint(async () => { throw Error("secret backend detail") })
  const response = await f.post(item)
  assert.equal(response.status, 409)
  assert.ok(!JSON.stringify(response).includes("secret"))
  assert.deepEqual(plain(f.written), [["_kovea_adding", "failed"]])
})

test("an unreadable cart is reported as unknown, never as empty", async () => {
  assert.equal((await endpoint(null, async () => null, "cart_1").api.GET()).status, 503)
  const full = await endpoint(null, async () => ({ items: [{ quantity: 2 }, { quantity: 1 }] }), "cart_1", "adding.3").api.GET()
  assert.deepEqual(plain(full.data), { count: 3, adding: "adding" })
})

test("the cart page never says empty while an item is on its way", () => {
  const Template = load("modules/cart/templates/index.tsx", {
    "./styles.module.css": { __esModule: true, default: {} }, "./items": { default: "items" }, "./summary": { default: "summary" },
    "../components/empty-cart-message": { __esModule: true, default: "empty" }, "../components/adding-to-cart": { __esModule: true, default: "adding" },
    "../components/sign-in-prompt": { default: "sign-in" }, "@modules/common/components/divider": { default: "hr" }, "@lib/util/adding-marker": marker,
  }).default
  const types = (tree) => !tree || typeof tree !== "object" ? [] : Array.isArray(tree) ? tree.flatMap(types) : [tree.type, ...types(tree.props?.children)]
  const show = (adding) => types(Template({ cart: null, customer: null, adding })).filter((type) => ["empty", "adding"].includes(type))
  assert.deepEqual(show("adding"), ["adding"])
  assert.deepEqual(show("failed"), ["adding", "empty"])
  assert.deepEqual(show(null), ["empty"])
})

test("share images use the public address in production", () => {
  const env = (vars) => load("lib/util/env.ts", { "./canonical-url": { CANONICAL_ORIGIN: "https://www.koveatouch.com" } }, { process: { env: vars } }).getBaseURL()
  assert.equal(env({ NODE_ENV: "production" }), "https://www.koveatouch.com")
  assert.equal(env({ NODE_ENV: "development" }), "https://localhost:8000")
})
