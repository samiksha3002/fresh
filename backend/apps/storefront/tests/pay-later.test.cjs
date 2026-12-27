const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), { createRequire } = require("node:module")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
function load(filename, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), { fileName: filename, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, process: { env: { NODE_ENV: "production" } }, Buffer, URL, AbortSignal, ...globals, require: name => Object.hasOwn(mocks, name) ? mocks[name] : createRequire(filename)(name) })
  return module.exports
}
const validation = load(path.join(root, "modules/checkout/components/single-page/validation.ts"))
const address = { full_name: "Synthetic Customer", email: "customer@example.test", phone: "+14155552671", address_1: "1 Test Way", address_2: "", city: "Test", province: "CA", country_code: "us", postal_code: "90210" }
test("validates international phones, supported countries, state codes and regional postal codes", () => {
  assert.equal(Object.keys(validation.addressErrors(address)).length, 0)
  assert.ok(validation.addressErrors({ ...address, phone: "555123" }).phone)
  assert.ok(validation.addressErrors({ ...address, province: "invalid" }).province)
  assert.ok(validation.addressErrors({ ...address, postal_code: "000" }).postal_code)
  assert.ok(validation.addressErrors({ ...address, country_code: "de" }).country_code)
  assert.equal(Object.keys(validation.addressErrors({ ...address, country_code: "gb", province: "London", postal_code: "SW1A 1AA" })).length, 0)
  assert.equal(Object.keys(validation.addressErrors({ ...address, country_code: "au", province: "NSW", postal_code: "2000" })).length, 0)
})
function fixture() {
  const values = new Map([["_medusa_cart_id", "cart_cookie_only"]]), calls = [], saved = []
  let reject = false, removeCount = 0
  const { checkoutProxy } = load(path.join(root, "lib/checkout-proxy.ts"), {
    "next/server": { NextResponse: { json: (data, init) => ({ data, ...init }) } },
    "next/headers": { cookies: async () => ({ get: key => values.has(key) ? { value: values.get(key) } : undefined, set: (key, value, options) => { saved.push({ key, value, options }); values.set(key, value) } }) },
    "next/cache": { revalidateTag: () => {} },
    "./data/cookies": { getCartId: async () => values.get("_medusa_cart_id"), getCacheTag: async () => "", removeCartId: async () => { removeCount++; values.delete("_medusa_cart_id") } },
    "./data/checkout": { checkoutRequest: async (action, body) => {
      calls.push({ action, body })
      if (reject) throw Error("PRIVATE_BACKEND_DETAIL")
      return { ok: true, json: async () => action.endsWith("complete") ? { receipt_token: "private-token" } : { cart: { id: body.cart_id }, quote_id: "quote" } }
    } },
  })
  function request(body, origin = "https://shop.example.test", host = "shop.example.test") {
    const request = new Request("https://localhost/api/checkout/complete", { method: "POST", headers: { origin, host, "Content-Type": "application/json" }, body: JSON.stringify(body) })
    request.nextUrl = new URL(request.url)
    return request
  }
  return { checkoutProxy, values, calls, saved, request, reject: () => { reject = true }, removes: () => removeCount }
}
test("new proxy checks the browser origin against its request host and overrides body cart IDs", async () => {
  const f = fixture()
  assert.equal((await f.checkoutProxy(f.request({ quote_id: "quote" }, "https://attacker.example.test"), "complete")).status, 403)
  assert.equal(f.calls.length, 0)
  const result = await f.checkoutProxy(f.request({ cart_id: "cart_attacker", address }, "https://shop.example.test"), "quote")
  assert.equal(result.status, 200)
  assert.equal(f.calls[0].body.cart_id, "cart_cookie_only")
  assert.equal(f.removes(), 0)
})
test("failed completions preserve the cart; successful completion stores a private receipt and handles retries", async () => {
  const failed = fixture(); failed.reject()
  const error = await failed.checkoutProxy(failed.request({ quote_id: "quote" }), "complete")
  assert.equal(error.status, 503)
  assert.ok(!JSON.stringify(error).includes("PRIVATE_BACKEND_DETAIL"))
  assert.equal(failed.removes(), 0)
  const f = fixture()
  const response = await f.checkoutProxy(f.request({ quote_id: "quote" }), "complete")
  assert.equal(response.status, 201)
  assert.equal(f.removes(), 1)
  assert.ok(!JSON.stringify(response.data).includes("private-token"))
  const cookie = f.saved.find(item => item.key === "_kovea_receipt")
  assert.ok(cookie.options.httpOnly && cookie.options.secure && cookie.options.sameSite === "strict")
  const retry = await f.checkoutProxy(f.request({ quote_id: "quote" }), "complete")
  assert.equal(retry.status, 201)
  assert.equal(f.calls.length, 1)
})
test("oversized requests are rejected before reaching the backend", async () => {
  const f = fixture()
  const result = await f.checkoutProxy(f.request({ notes: "x".repeat(17000) }), "quote")
  assert.equal(result.status, 413)
  assert.equal(f.calls.length, 0)
})
