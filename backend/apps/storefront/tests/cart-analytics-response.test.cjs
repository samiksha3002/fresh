const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
function load(file, mocks) {
  const module = { exports: {} }
  const code = ts.transpileModule(
    fs.readFileSync(path.join(root, file), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    }
  ).outputText
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    console: { log() {}, error() {} },
    require: (name) => {
      if (name in mocks) return mocks[name]
      throw Error("Unexpected import: " + name)
    },
  })
  return module.exports
}
function fixture(currency, { missingTotals = false, failed = false } = {}) {
  const calls = [],
    tags = [],
    syncs = []
  let returned
  const respond = (quantity, query) => {
    if (failed) throw Error("Mutation failed")
    const fields = query.fields?.split(",") || []
    const totals =
      !missingTotals &&
      fields.includes("+items.total") &&
      fields.includes("+items.tax_total")
    returned = {
      id: "cart_verified",
      currency_code: currency,
      items: [
        {
          id: "item_verified",
          product_id: "prod_verified",
          variant_id: "variant_verified",
          product_title: "Catalog cleanser",
          quantity,
          ...(totals ? { total: quantity * 12, tax_total: quantity * 2 } : {}),
        },
      ],
    }
    return { cart: returned }
  }
  const api = load("lib/data/cart.ts", {
    "@lib/config": {
      sdk: {
        store: {
          cart: {
            createLineItem: async (...args) => {
              calls.push(["create", ...args])
              return respond(args[1].quantity, args[2])
            },
            updateLineItem: async (...args) => {
              calls.push(["update", ...args])
              return respond(args[2].quantity, args[3])
            },
          },
        },
      },
    },
    "@lib/util/medusa-error": {
      __esModule: true,
      default: (error) => {
        throw error
      },
    },
    "next/cache": { revalidateTag: (tag) => tags.push(tag) },
    "next/navigation": {
      redirect() {
        throw Error("Unexpected redirect")
      },
    },
    "./cookies": {
      getCartId: async () => "cart_verified",
      getAuthHeaders: async () => ({ authorization: "fixture-auth" }),
      getCacheTag: async (tag) => tag + "-fixture",
    },
    "./regions": {},
    "@lib/data/locale-actions": {},
    "./cart-region": {
      synchronizeCartRegion: async (country) => {
        syncs.push(country)
        return { status: "ready", cartId: "cart_verified" }
      },
    },
  })
  const ecommerce = load("lib/util/ecommerce.ts", { "./analytics": {} })
  return { api, ecommerce, calls, tags, syncs, returned: () => returned }
}
for (const [country, currency] of [
  ["us", "usd"],
  ["gb", "gbp"],
  ["au", "aud"],
]) {
  test(`${country}: product addition requests calculated fields without changing mutation, identity or regional synchronization`, async () => {
    const f = fixture(currency)
    const cart = await f.api.addToCart({
      variantId: "variant_verified",
      quantity: 1,
      countryCode: country,
    })
    assert.equal(cart, f.returned())
    assert.deepEqual(f.syncs, [country])
    const [name, id, body, query, headers] = f.calls[0]
    assert.equal(name, "create")
    assert.equal(id, "cart_verified")
    assert.equal(
      JSON.stringify(body),
      JSON.stringify({ variant_id: "variant_verified", quantity: 1 })
    )
    assert.equal(query.fields, "+items.total,+items.tax_total")
    assert.equal(headers.authorization, "fixture-auth")
    assert.deepEqual(f.tags, ["carts-fixture"])
    const data = f.ecommerce.cartEcommerceData(cart, "variant_verified", 1)
    assert.equal(data.currency, currency.toUpperCase())
    assert.equal(data.value, 10)
    assert.equal(data.items[0].price, 10)
    assert.equal(data.items[0].quantity, 1)
    assert.equal(data.items[0].item_name, "Catalog cleanser")
    assert.equal(f.calls.length, 1)
  })
  test(`${country}: quantity increase returns verified totals for the added delta and retains cache invalidation`, async () => {
    const f = fixture(currency)
    const cart = await f.api.updateLineItem({
      lineId: "item_verified",
      quantity: 3,
    })
    const [name, id, lineId, body, query, headers] = f.calls[0]
    assert.equal(name, "update")
    assert.equal(id, "cart_verified")
    assert.equal(lineId, "item_verified")
    assert.equal(body.quantity, 3)
    assert.equal(query.fields, "+items.total,+items.tax_total")
    assert.equal(headers.authorization, "fixture-auth")
    assert.deepEqual(f.tags, ["carts-fixture", "fulfillment-fixture"])
    assert.equal(cart, f.returned())
    assert.equal(cart.items[0].quantity, 3)
    const data = f.ecommerce.cartEcommerceData(cart, "variant_verified", 1)
    assert.equal(data.currency, currency.toUpperCase())
    assert.equal(data.value, 10)
    assert.equal(data.items[0].quantity, 1)
    assert.equal(f.calls.length, 1)
  })
}
test("missing calculated fields still suppress analytics without fabricating values or failing a successful cart mutation", async () => {
  const f = fixture("usd", { missingTotals: true })
  const cart = await f.api.addToCart({
    variantId: "variant_verified",
    quantity: 1,
    countryCode: "us",
  })
  assert.equal(cart.id, "cart_verified")
  assert.equal(cart.items[0].quantity, 1)
  assert.equal(f.ecommerce.cartEcommerceData(cart, "variant_verified", 1), null)
})
test("failed mutations keep their original error and do not invalidate successful-cart caches", async () => {
  for (const method of ["addToCart", "updateLineItem"]) {
    const f = fixture("usd", { failed: true })
    await assert.rejects(
      () =>
        f.api[method](
          method === "addToCart"
            ? { variantId: "variant_verified", quantity: 1, countryCode: "us" }
            : { lineId: "item_verified", quantity: 2 }
        ),
      /Mutation failed/
    )
    assert.equal(f.calls.length, 1)
    assert.equal(f.tags.length, 0)
  }
})
