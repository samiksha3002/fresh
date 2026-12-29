// A slow or failing backend gets one more try. Writes and personal data never do.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

const root = path.resolve(__dirname, "../src")
function load(file, mocks = {}, env = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, {
    module, exports: module.exports, AbortSignal, structuredClone, Date, Promise, Map, JSON, process: { env },
    // Timers without the wait, so the tests stay quick.
    setTimeout: run => setImmediate(run),
    require: name => { if (Object.hasOwn(mocks, name)) return mocks[name]; throw new Error(name) },
  })
  return module.exports
}
const util = load("lib/util/catalog-read.ts")
const failure = props => Object.assign(new Error("x"), props)

function client(answers, { env, guest = false, lane } = {}) {
  const calls = []
  const store = new Map()
  const { sdk } = load("lib/config.ts", {
    "@lib/util/catalog-read": util,
    "@lib/util/get-locale-header": { getLocaleHeader: async () => ({}) },
    "@lib/util/guest-render": { GUEST_CACHE_SECONDS: 60, GUEST_CACHE_TAG: "g", isGuestRender: () => guest },
    "@lib/util/request-lane": { requestLane: async () => lane },
    react: { cache: () => () => store },
    "@medusajs/js-sdk": { __esModule: true, default: class { client = { fetch: async (url, init) => {
      calls.push({ url, init })
      const answer = answers[Math.min(calls.length, answers.length) - 1]
      if (answer instanceof Error) throw answer
      return answer
    } } } },
  }, env)
  return { calls, read: sdk.client.fetch }
}

for (const [label, error] of [
  ["a timeout", failure({ name: "TimeoutError" })], ["a lost connection", failure({ name: "TypeError" })],
  ["a 500", failure({ status: 500 })], ["a 503", failure({ status: 503 })],
]) test(`${label} is tried once more, then answered`, async () => {
  const { calls, read } = client([error, { products: [1] }])
  assert.deepEqual(await read("/store/products", { query: { limit: 1 } }), { products: [1] })
  assert.equal(calls.length, 2)
  assert.notEqual(calls[0].init.signal, calls[1].init.signal)
})
test("a backend that stays down is asked twice, not forever", async () => {
  const down = failure({ status: 503 })
  const { calls, read } = client([down])
  await assert.rejects(read("/store/regions"), error => error === down)
  assert.equal(calls.length, 2)
})
test("real answers and Next.js control flow are passed on at once", async () => {
  for (const error of [failure({ status: 404 }), failure({ status: 401 }), failure({ name: "TypeError", digest: "DYNAMIC_SERVER_USAGE" })]) {
    const { calls, read } = client([error])
    await assert.rejects(read("/store/products"), thrown => thrown === error)
    assert.equal(calls.length, 1)
  }
})
test("a cart that could not be read is looked at again and never stored", async () => {
  const { calls, read } = client([failure({ status: 503 }), { cart: { id: "c" } }])
  assert.equal((await read("/store/carts/c", { method: "GET", cache: "no-store" })).cart.id, "c")
  assert.ok(calls.length === 2 && calls.every(call => call.init.cache === "no-store"))
})
test("writes, customers, orders and checkout are never repeated", async () => {
  for (const [url, method] of [
    ["/store/carts", "POST"], ["/store/carts/c/line-items", "POST"], ["/store/carts/c", "POST"], ["/store/carts/c/line-items/i", "DELETE"], ["/store/customers/me", "GET"],
    ["/store/orders/o", "GET"], ["/store/pay-later/quote", "POST"], ["/store/products", "POST"], ["/store/product-reviews", "GET"],
  ]) {
    const { calls, read } = client([failure({ status: 503 })])
    const signal = AbortSignal.timeout(1000)
    await assert.rejects(read(url, { method, signal }))
    assert.equal(calls.length, 1, `${method} ${url}`)
    assert.equal(calls[0].init.signal, signal)
  }
})
test("the same read in one page is asked once and never shared by reference", async () => {
  const { calls, read } = client([{ products: [{ id: 1 }] }])
  const [first, second] = await Promise.all([read("/store/products"), read("/store/products")])
  assert.equal(calls.length, 1)
  first.products[0].id = 2
  assert.equal(second.products[0].id, 1)
  await read("/store/products", { headers: { authorization: "Bearer t" } })
  assert.equal(calls.length, 2)
})
test("the build keeps its own retries", async () => {
  const { calls, read } = client([failure({ status: 503 })], { env: { NEXT_PHASE: "phase-production-build" } })
  await assert.rejects(read("/store/regions"))
  assert.equal(calls.length, 1)
})
test("no retry once the time for the whole answer is used up", async () => {
  let calls = 0
  await assert.rejects(util.readWithRetry(async () => { calls++; throw failure({ status: 503 }) }, { deadline: Date.now() + 500 }))
  assert.equal(calls, 1)
})
