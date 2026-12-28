const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
const jsx = (type, props) => ({ type, props })
function load(file, mocks = {}) {
  file = file.replace(/\\/g, "/")
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, console, URLSearchParams,
    require(name) {
      if (name in mocks) return mocks[name]
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
      if (name === "react") return {}
      if (name === "@medusajs/ui") return { Button: "button", clx: (...args) => args.filter(x => typeof x === "string").join(" ") }
      if (name.startsWith("@lib/util/")) return load("lib/util/" + name.slice(10) + ".ts", mocks)
      if (name.startsWith(".") && file.startsWith("lib/util/")) return load(path.join(path.dirname(file), name) + ".ts", mocks)
      return { __esModule: true, default: name }
    },
  })
  return module.exports
}
function nodes(tree) {
  if (!tree || typeof tree !== "object") return []
  if (Array.isArray(tree)) return tree.flatMap(nodes)
  return [tree, ...nodes(tree.props?.children)]
}
const plain = value => JSON.parse(JSON.stringify(value))
for (const [country, currency, amount] of [["us", "usd", 21.98], ["gb", "gbp", 17.65], ["au", "aud", 34.5]]) {
  const variant = { id: "fixture-variant", options: [], manage_inventory: true, inventory_quantity: 4,
    calculated_price: { calculated_amount: amount, original_amount: amount, currency_code: currency, calculated_price: { price_list_type: "default" } } }
  const product = { id: "fixture-product", title: "Fixture cleanser", variants: [variant], options: [] }
  test(`${country}: product and mobile prices use regional currency and amount`, () => {
    const price = load("lib/util/get-product-price.ts").getProductPrice({ product, variantId: variant.id })
    assert.equal(price.variantPrice.calculated_price_number, amount)
    assert.equal(price.variantPrice.currency_code, currency)
    const expected = new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount)
    assert.equal(price.variantPrice.calculated_price, expected)
    const Mobile = load("modules/products/components/product-actions/mobile-actions.tsx", {
      react: { useMemo: fn => fn(), useCallback: fn => fn, useRef: () => ({ current: null }) },
      "next/dynamic": { __esModule: true, default: () => "options-dialog" }, "@headlessui/react": { Dialog: { Panel: "panel" }, Transition: { Child: "transition-child" } },
      "@lib/hooks/use-toggle-state": { __esModule: true, default: () => ({ state: false }) },
    }).default
    const handler = () => {}
    const tree = Mobile({ product, variant, options: {}, inStock: true, show: true, handleAddToCart: handler })
    const button = nodes(tree).find(x => x.props?.["data-testid"] === "mobile-cart-button")
    assert.equal(button.props.disabled, false)
    assert.equal(button.props.onClick, handler)
    assert.ok(JSON.stringify(tree).includes(expected))
  })
  test(`${country}: desktop and mobile Add to Cart pass selected variant and current country without writes`, async () => {
    const calls = []
    const state = []
    const Actions = load("modules/products/components/product-actions/index.tsx", {
      react: { useMemo: fn => fn(), useCallback: fn => fn, useEffect() {}, useRef: () => ({}), useState: value => [typeof value === "function" ? value() : value, next => state.push(next)] },
      "next/navigation": { useParams: () => ({ countryCode: country }), usePathname: () => `/${country}/products/fixture`, useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) },
      lodash: { isEqual: (a, b) => JSON.stringify(a) === JSON.stringify(b) },
      "@lib/hooks/use-in-view": { useIntersection: () => false },
      "@lib/util/add-to-cart": { ADDED: "Added to your cart.", addProblem: (error) => error.message, recentlyAdded: () => false, addToCart: async args => { calls.push(args); return { id: "memory-only" } } },
      "@lib/util/ecommerce": { productViewData: () => ({}), cartEcommerceData: () => ({}), trackEcommerce() {} },
    }).default
    for (const stock of [4, 0]) {
      variant.inventory_quantity = stock
      const tree = Actions({ product })
      const desktop = nodes(tree).find(x => x.props?.["data-testid"] === "add-product-button")
      const mobile = nodes(tree).find(x => x.props?.handleAddToCart)
      assert.equal(desktop.props.disabled, stock === 0)
      assert.equal(mobile.props.inStock, stock > 0)
      assert.equal(typeof mobile.props.handleAddToCart, "function")
      await desktop.props.onClick()
    }
    variant.inventory_quantity = 4
    assert.deepEqual(plain(calls), [{ variantId: variant.id, quantity: 1, countryCode: country }])
    assert.ok(state.includes(true)); assert.equal(state.at(-1), false)
  })
  test(`${country}: populated checkout keeps cart, region, address, shipping/payment methods and totals`, async () => {
    const cart = { id: "fixture-cart", region: { id: `fixture-${country}` }, currency_code: currency,
      items: [{ id: "fixture-item", quantity: 2, total: amount * 2 }],
      shipping_address: { first_name: "Test", last_name: "Shopper", country_code: country },
      item_subtotal: amount * 2, shipping_subtotal: 5, discount_subtotal: 2, tax_total: 1, total: amount * 2 + 4 }
    const shipping = [{ id: "fixture-shipping", amount: 5 }], payment = [{ id: "fixture-payment" }]
    const Form = load("modules/checkout/templates/checkout-form/index.tsx", {
      "@lib/data/fulfillment": { listCartShippingMethods: async id => { assert.equal(id, cart.id); return shipping } },
      "@lib/data/payment": { listCartPaymentMethods: async id => { assert.equal(id, cart.region.id); return payment } },
    }).default
    const tree = await Form({ cart, customer: null, countryCode: country })
    const children = tree.props.children
    assert.equal(children.length, 4)
    children.forEach(child => assert.equal(child.props.cart, cart))
    assert.equal(children[1].props.countryCode, country)
    assert.equal(children[1].props.availableShippingMethods, shipping)
    assert.equal(children[2].props.availablePaymentMethods, payment)
    const totals = load("modules/common/components/cart-totals/index.tsx").default({ totals: cart })
    for (const [id, amount] of [["subtotal", cart.item_subtotal], ["shipping", 5], ["discount", 2], ["taxes", 1], ["total", cart.total]]) {
      const element = nodes(totals).find(x => x.props?.["data-testid"] === `cart-${id}`)
      assert.equal(element.props["data-value"], amount)
    }
  })
}
