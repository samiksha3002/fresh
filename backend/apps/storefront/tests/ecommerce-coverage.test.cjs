const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
function fixture() {
  const events = [],
    storage = new Map(),
    locks = new Map()
  let preference = null
  const window = {
    location: {
      origin: "https://www.koveatouch.com",
      pathname: "/us/checkout",
    },
    dispatchEvent() {},
    "ga-disable-G-LL0GGMMC7N": false,
    gtag: (...args) => events.push(args),
  }
  const module = { exports: {} }
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(path.join(root, "lib/util/ecommerce.ts"), "utf8"),
      {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2020,
        },
      }
    ).outputText,
    {
      module,
      exports: module.exports,
      window,
      Event,
      TextEncoder,
      Uint8Array,
      crypto: require("node:crypto").webcrypto,
      localStorage: {
        getItem: (key) => storage.get(key) || null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
      },
      navigator: {
        locks: {
          request(key, callback) {
            const next = (locks.get(key) || Promise.resolve()).then(callback)
            locks.set(
              key,
              next.catch(() => {})
            )
            return next
          },
        },
      },
      require: () => ({
        MEASUREMENT_ID: "G-LL0GGMMC7N",
        analyticsPath: () => "/us/checkout",
        readConsent: () => preference,
      }),
    }
  )
  return {
    ...module.exports,
    events,
    storage,
    window,
    accept() {
      preference = "accepted"
      module.exports.setEcommerceConsent(true)
    },
    reject() {
      preference = "rejected"
      module.exports.setEcommerceConsent(false)
    },
  }
}
const line = () => ({
  product_id: "prod_abc",
  variant_id: "variant_abc",
  product_title: "Daily Cleanser",
  title: "PRIVATE CUSTOMER NOTE",
  quantity: 2,
  total: 24,
  tax_total: 4,
})
const cart = () => ({ id: "cart_abc", currency_code: "gbp", items: [line()] })
test("all purchase-funnel events include catalog names and major-unit values, stripping customer fields", () => {
  const f = fixture()
  f.accept()
  const data = f.cartEcommerceData(cart())
  for (const name of [
    "view_item_list",
    "select_item",
    "view_item",
    "add_to_cart",
    "remove_from_cart",
    "view_cart",
    "begin_checkout",
    "add_shipping_info",
    "add_payment_info",
  ]) {
    assert.equal(
      f.trackEcommerce(name, {
        ...data,
        email: "private@example.invalid",
        shipping_tier: "shipping",
        payment_type: "card",
      }),
      true
    )
    const payload = f.events.at(-1)[2]
    assert.equal(payload.items[0].item_name, "Daily Cleanser")
    assert.equal(payload.value, 20)
    assert.equal(payload.currency, "GBP")
    assert.ok(!JSON.stringify(payload).includes("PRIVATE"))
    assert.equal(payload.email, undefined)
    assert.equal(
      payload.shipping_tier,
      name === "add_shipping_info" ? "shipping" : undefined
    )
    assert.equal(
      payload.payment_type,
      name === "add_payment_info" ? "card" : undefined
    )
  }
  const viewed = f.productViewData({
    id: "prod_abc",
    title: "Catalog Serum",
    variants: [
      {
        id: "variant_abc",
        calculated_price: { currency_code: "aud", calculated_amount: 12.5 },
      },
    ],
  })
  assert.equal(viewed.items[0].item_name, "Catalog Serum")
  assert.equal(viewed.value, 12.5)
  delete cart().items[0].product_title
  const unnamed = line()
  delete unnamed.product_title
  assert.equal(
    f.lineEcommerceData("usd", unnamed).items[0].item_name,
    undefined
  )
})
test("consent gates every event, withdrawal prevents sends and failed consent never consumes deduplication", () => {
  const f = fixture(),
    data = f.cartEcommerceData(cart())
  assert.equal(
    f.trackCheckoutStep("add_shipping_info", "cart_abc", "option_abc", data),
    false
  )
  f.accept()
  assert.equal(
    f.trackCheckoutStep("add_shipping_info", "cart_abc", "option_abc", data),
    true
  )
  assert.equal(
    f.trackCheckoutStep("add_shipping_info", "cart_abc", "option_abc", data),
    false
  )
  f.reject()
  assert.equal(f.trackEcommerce("remove_from_cart", data), false)
  assert.equal(f.events.length, 1)
})
test("quantity deltas are exact and invalid quantities or tax values are suppressed", () => {
  const f = fixture()
  assert.equal(f.lineEcommerceData("usd", line(), 1).value, 10)
  assert.equal(
    f.cartEcommerceData(cart(), "variant_abc", 1).items[0].quantity,
    1
  )
  for (const quantity of [-1, 0, 3, 1.5, NaN])
    assert.equal(f.lineEcommerceData("usd", line(), quantity), null)
  assert.equal(f.lineEcommerceData("usd", { ...line(), tax_total: 25 }), null)
})
test("purchase keeps catalog names and cross-call persistent transaction deduplication", async () => {
  const f = fixture()
  f.accept()
  const data = f.purchaseData({
    ...cart(),
    id: "order_abc",
    status: "pending",
    tax_total: 4,
    shipping_total: 6,
    shipping_tax_total: 1,
  })
  await Promise.all([f.trackPurchase(data), f.trackPurchase(data)])
  assert.equal(f.events.length, 1)
  assert.equal(f.events[0][2].items[0].item_name, "Daily Cleanser")
  assert.equal(f.events[0][2].shipping, 5)
  assert.equal(f.events[0][2].tax, 4)
  assert.equal(await f.trackPurchase(data), false)
  assert.ok([...f.storage.keys()].every((key) => !key.includes("order_abc")))
})

test("privacy policy uses verified Kovea support details without inherited Shopify, RS or postal claims", () => {
  const source = fs.readFileSync(
    path.join(root, "app/[countryCode]/(main)/privacy-policy/page.tsx"),
    "utf8"
  )
  assert.ok(!/rsskincare|shopify|11111 Nexus|Stafford/i.test(source))
  assert.ok(source.includes("koveatouchofficial@gmail.com"))
  assert.ok(source.includes("https://wa.me/919307468847"))
  assert.ok(source.includes("only after you accept analytics"))
})
function component(file, f, actions = {}, globals = {}) {
  const module = { exports: {} }
  const effects = []
  const ui = { Table: { Row: "tr", Cell: "td" }, Text: "p", clx: () => "" }
  vm.runInNewContext(
    ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      window: f.window,
      ...globals,
      require(name) {
        if (name === "react/jsx-runtime") return require(name)
        if (name === "react")
          return (
            globals.react || {
              useState: (value) => [value, () => {}],
              useRef: (value) => ({ current: value }),
              useEffect: (effect) => effects.push(effect),
            }
          )
        if (name === "@lib/util/ecommerce") return f
        if (name === "@lib/data/cart") return actions
        if (name === "@medusajs/ui") return ui
        if (name === "@medusajs/icons")
          return { Spinner: "spinner", Trash: "trash" }
        if (name.includes("cart-item-select"))
          return { __esModule: true, default: "select" }
        return { __esModule: true, default: "widget" }
      },
    }
  )
  return { render: module.exports.default, effects }
}
function find(node, type) {
  if (!node || typeof node !== "object") return null
  if (Array.isArray(node))
    return node.map((child) => find(child, type)).find(Boolean)
  if (node.type === type) return node
  return find(node.props?.children, type)
}
test("quantity changes emit only after successful mutations, with exact added/removed deltas", async () => {
  for (const [quantity, failed, expected] of [
    [3, false, "add_to_cart"],
    [1, false, "remove_from_cart"],
    [3, true, null],
    [2, false, null],
  ]) {
    const f = fixture()
    f.accept()
    const action = async () => {
      if (failed) throw Error("fixture failure")
      return {
        ...cart(),
        items: [{ ...line(), quantity: 3, total: 36, tax_total: 6 }],
      }
    }
    const c = component("modules/cart/components/item/index.tsx", f, {
      updateLineItem: action,
    })
    const tree = c.render({
      item: { ...line(), id: "item_abc" },
      currencyCode: "usd",
    })
    await find(tree, "select").props.onChange({
      target: { value: String(quantity) },
    })
    assert.equal(f.events.length, expected ? 1 : 0)
    if (expected) {
      assert.equal(f.events[0][1], expected)
      assert.equal(f.events[0][2].items[0].quantity, 1)
      assert.equal(f.events[0][2].value, 10)
    }
  }
})
test("delete events wait for success and repeated clicks are guarded; failed deletes emit nothing", async () => {
  for (const failed of [false, true]) {
    const f = fixture()
    f.accept()
    let resolveAction,
      calls = 0
    const pending = new Promise((resolve, reject) => {
      resolveAction = () => (failed ? reject(Error("failure")) : resolve())
    })
    const c = component(
      "modules/common/components/delete-button/index.tsx",
      f,
      {
        deleteLineItem: () => {
          calls++
          return pending
        },
      }
    )
    const tree = c.render({
      id: "item_abc",
      analyticsData: f.cartEcommerceData(cart()),
    })
    const first = find(tree, "button").props.onClick()
    await find(tree, "button").props.onClick()
    assert.equal(f.events.length, 0)
    assert.equal(calls, 1)
    resolveAction()
    await first
    assert.equal(f.events.length, failed ? 0 : 1)
    if (!failed) assert.equal(f.events[0][1], "remove_from_cart")
  }
})
test("visible list impressions retry after consent once; unconsented selections are never replayed", () => {
  const f = fixture(),
    handlers = new Map(),
    linkHandlers = new Map()
  f.window.addEventListener = (name, fn) => handlers.set(name, fn)
  f.window.removeEventListener = (name) => handlers.delete(name)
  f.window.dispatchEvent = (event) => handlers.get(event.type)?.()
  const link = {
    addEventListener: (name, fn) => linkHandlers.set(name, fn),
    removeEventListener: (name) => linkHandlers.delete(name),
  }
  let callback,
    effect,
    count = 0
  const react = {
    useRef: (initial) =>
      count++ === 0
        ? { current: { closest: () => link } }
        : { current: initial },
    useEffect: (fn) => {
      effect = fn
    },
  }
  const c = component(
    "modules/common/components/product-card-events/index.tsx",
    f,
    {},
    {
      react,
      IntersectionObserver: class {
        constructor(fn) {
          callback = fn
        }
        observe() {}
        disconnect() {}
      },
    }
  )
  c.render({ data: f.cartEcommerceData(cart()) })
  const cleanup = effect()
  callback([{ isIntersecting: true }])
  linkHandlers.get("click")()
  assert.equal(f.events.length, 0)
  f.accept()
  assert.equal(f.events.length, 1)
  assert.equal(f.events[0][1], "view_item_list")
  callback([{ isIntersecting: true }])
  assert.equal(f.events.length, 1)
  linkHandlers.get("click")()
  assert.equal(f.events[1][1], "select_item")
  f.reject()
  linkHandlers.get("click")()
  assert.equal(f.events.length, 2)
  cleanup()
  assert.equal(handlers.size, 0)
  assert.equal(linkHandlers.size, 0)
})
test("page impression deduplication survives remounts and variant queries but resets on actual page visits", () => {
  const f = fixture(), data = f.cartEcommerceData(cart()); f.accept()
  assert.equal(f.trackPageEcommerce("view_item", data, "prod_abc"), true)
  assert.equal(f.trackPageEcommerce("view_item", data, "prod_abc"), false)
  f.window.location.pathname = "/us/store"; f.setEcommercePage("/us/store")
  f.window.location.pathname = "/us/checkout"; f.setEcommercePage("/us/checkout")
  assert.equal(f.trackPageEcommerce("view_item", data, "prod_abc"), true)
  f.reject(); assert.equal(f.trackPageEcommerce("view_cart", data, "cart_abc"), false)
  f.accept(); assert.equal(f.trackPageEcommerce("view_cart", data, "cart_abc"), true)
})
