const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
function load(file, deps = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, URL, process: { env: {} }, require: name => deps[name] ?? {} })
  return module.exports
}
const NextResponse = class { constructor(body, init = {}) { this.body = body; this.status = init.status ?? 200; this.headers = new Map(Object.entries(init.headers ?? {})) } static next() { return new this() } static redirect(url) { return new this(String(url), { status: 307 }) } }
const middleware = load("middleware.ts", { "next/server": { NextResponse } }).middleware
for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) test(method + " rejected before server action/API execution", () => {
  for (const pathname of ["/us/checkout", "/api/orders", "/gb/cart", "/_next/anything"]) {
    const result = middleware({ method, nextUrl: { pathname }, url: "https://demo.invalid" + pathname })
    assert.equal(result.status, 405)
  }
})
test("checkout routes are read-only and not indexed", () => {
  for (const country of ["us", "gb", "au"]) {
    const result = middleware({ method: "GET", nextUrl: { pathname: `/${country}/checkout` }, url: `https://demo.invalid/${country}/checkout` })
    assert.equal(result.status, 200)
    assert.equal(result.headers.get("X-Robots-Tag"), "noindex, nofollow, noarchive")
  }
})
test("order completion and payment session actions reject without dependencies", async () => {
  const cart = load("lib/data/cart.ts")
  await assert.rejects(() => cart.placeOrder("cart_demo"), /order submission is disabled/)
  await assert.rejects(() => cart.initiatePaymentSession({}, {}), /payments are disabled/)
})
test("SDK write guard makes no backend calls", async () => {
  let requests = 0
  class Medusa { constructor() { this.client = { fetch: async () => { requests++; return {} } } } }
  const { sdk } = load("lib/config.ts", { "@medusajs/js-sdk": { __esModule: true, default: Medusa }, "@lib/util/get-locale-header": { getLocaleHeader: async () => ({}) } })
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) await assert.rejects(() => sdk.client.fetch("/store/carts", { method }), /writes are disabled/)
  assert.equal(requests, 0)
  await sdk.client.fetch("/store/regions", { method: "GET" })
  assert.equal(requests, 1)
})
test("no enabled order button or Stripe initialization in demo", () => {
  const jsx = require("react/jsx-runtime")
  const Button = load("modules/checkout/components/payment-button/index.tsx", { "react/jsx-runtime": jsx }).default
  assert.equal(Button({}).props.disabled, true)
  const wrapper = fs.readFileSync(path.join(__dirname, "../src/modules/checkout/components/payment-wrapper/index.tsx"), "utf8")
  const page = fs.readFileSync(path.join(__dirname, "../src/app/[countryCode]/(checkout)/checkout/page.tsx"), "utf8")
  assert.ok(!wrapper.includes("loadStripe"))
  assert.ok(page.includes("CheckoutDemo") && !page.includes("synchronizeCheckoutCart"))
})
