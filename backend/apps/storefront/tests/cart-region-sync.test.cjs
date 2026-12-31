const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("fs"),
  path = require("path"),
  vm = require("vm"),
  ts = require("typescript")
const root = path.resolve(__dirname, "../src")
const plain = (x) => JSON.parse(JSON.stringify(x))
const jsx = (type, props) => ({ type, props })
function load(file, mocks) {
  const module = { exports: {} }
  const code = ts.transpileModule(
    fs.readFileSync(path.join(root, file), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }
  ).outputText
  vm.runInNewContext(code, {
    module,
    exports: module.exports,
    console: { log() {}, error() {} },
    require(n) {
      if (n === "react/jsx-runtime") return { jsx, jsxs: jsx }
      if (n in mocks) return mocks[n]
      throw Error("Unexpected import " + n)
    },
  })
  return module.exports
}
function setup(from = "gb", to = "us", options = {}) {
  const currencies = { us: "usd", gb: "gbp", au: "aud" },
    amounts = { us: 17.99, gb: 13.86, au: 27.19 },
    region = (c) => ({
      id: "region-" + c,
      currency_code: currencies[c],
      countries: [{ iso_2: c }],
    })
  let cart = {
    id: "cart-test",
    region_id: region(from).id,
    currency_code: currencies[from],
    region: region(from),
    sales_channel_id: "channel-test",
    items: [
      {
        id: "item-one",
        product_id: "prod-one",
        variant_id: "variant-one",
        title: "Cream",
        quantity: 2,
        unit_price: amounts[from],
      },
      {
        id: "item-two",
        product_id: "prod-two",
        variant_id: "variant-two",
        title: "Cleanser",
        quantity: 3,
        unit_price: amounts[from],
      },
    ],
  }
  const calls = []
  const sdk = {
    client: {
      async fetch(url, opts) {
        calls.push({ url, opts: plain(opts) })
        if (options.readError) throw Error("offline")
        if (url.startsWith("/store/carts/")) return { cart: plain(cart) }
        assert.equal(url, "/store/products")
        let products = cart.items.map((i) => ({
          id: i.product_id,
          variants: [
            {
              id: i.variant_id,
              calculated_price: {
                currency_code: currencies[to],
                calculated_amount: amounts[to],
              },
            },
          ],
        }))
        if (options.products) products = options.products(products)
        return { products, count: products.length }
      },
    },
    store: {
      cart: {
        async update(id, data, query, headers) {
          calls.push({ update: id, data: plain(data), headers })
          if (options.updateError) throw Error("inventory unavailable")
          assert.equal(id, cart.id)
          assert.deepEqual(plain(data), {
            region_id: region(to).id,
            shipping_address: { country_code: to },
          })
          cart = {
            ...cart,
            region_id: region(to).id,
            currency_code: currencies[to],
            region: region(to),
            items: cart.items.map((i) => ({ ...i, unit_price: amounts[to] })),
          }
          return { cart: plain(cart) }
        },
      },
    },
  }
  const api = load("lib/data/cart-region.ts", {
    "@lib/config": { sdk },
    "@medusajs/types": {},
    "next/cache": { revalidateTag: (tag) => calls.push({ tag }) },
    "./cookies": {
      getCartId: async () => (options.noCart ? undefined : cart.id),
      getAuthHeaders: async () => ({ authorization: "test-customer" }),
      getCacheTag: async (name) => name + "-test",
    },
    "./regions": { getRegion: async (country) => region(country) },
  })
  return {
    ...api,
    calls,
    getCart: () => cart,
    setCart: (next) => {
      cart = next
    },
    amounts,
    currencies,
  }
}
for (const from of ["us", "gb", "au"])
  for (const to of ["us", "gb", "au"])
    test(`${from} -> ${to}: existing identity and quantities survive with correct regional prices`, async () => {
      const s = setup(from, to)
      const before = plain(s.getCart())
      const result = await s.synchronizeCartRegion(to)
      assert.equal(result.status, "ready")
      assert.equal(result.cartId, before.id)
      const after = s.getCart()
      assert.equal(after.currency_code, s.currencies[to])
      assert.deepEqual(
        after.items.map((i) => [i.id, i.variant_id, i.quantity]),
        before.items.map((i) => [i.id, i.variant_id, i.quantity])
      )
      after.items.forEach((i) => assert.equal(i.unit_price, s.amounts[to]))
      assert.equal(s.calls.filter((c) => c.update).length, from === to ? 0 : 1)
      s.calls
        .filter((c) => c.url)
        .forEach((c) => assert.equal(c.opts.cache, "no-store"))
      assert.ok(s.calls.some((c) => c.tag === "carts-test"))
      assert.ok(s.calls.some((c) => c.tag === "fulfillment-test"))
    })
test("No cart: visiting a country never creates one", async () => {
  const s = setup("us", "gb", { noCart: true })
  assert.deepEqual(plain(await s.synchronizeCartRegion("gb")), {
    status: "ready",
  })
  assert.equal(s.calls.length, 0)
})
test("Unsupported countries never touch the cart", async () => {
  const s = setup()
  assert.equal((await s.synchronizeCartRegion("xx")).status, "error")
  assert.equal(s.calls.length, 0)
})
for (const [name, products] of [
  ["unpublished product", (p) => p.slice(1)],
  ["missing variant", (p) => p.map((x) => ({ ...x, variants: [] }))],
  [
    "missing price",
    (p) =>
      p.map((x) => ({
        ...x,
        variants: x.variants.map((v) => ({ ...v, calculated_price: null })),
      })),
  ],
  [
    "wrong currency",
    (p) =>
      p.map((x) => ({
        ...x,
        variants: x.variants.map((v) => ({
          ...v,
          calculated_price: { currency_code: "gbp", calculated_amount: 10 },
        })),
      })),
  ],
  [
    "invalid price",
    (p) =>
      p.map((x) => ({
        ...x,
        variants: x.variants.map((v) => ({
          ...v,
          calculated_price: { currency_code: "usd", calculated_amount: -1 },
        })),
      })),
  ],
])
  test(
    name + ": retain all items and original region with recoverable message",
    async () => {
      const s = setup("gb", "us", { products }),
        before = plain(s.getCart())
      const r = await s.synchronizeCartRegion("us")
      assert.equal(r.status, "unavailable")
      assert.equal(r.previousCountry, "gb")
      assert.match(r.message, /No items have been removed/)
      assert.deepEqual(s.getCart(), before)
      assert.equal(s.calls.filter((c) => c.update).length, 0)
    }
  )
test("Zero-price products are valid regional products", async () => {
  const s = setup("gb", "us", {
    products: (p) =>
      p.map((x) => ({
        ...x,
        variants: x.variants.map((v) => ({
          ...v,
          calculated_price: { currency_code: "usd", calculated_amount: 0 },
        })),
      })),
  })
  assert.equal((await s.synchronizeCartRegion("us")).status, "ready")
})
for (const condition of ["readError", "updateError"])
  test(
    condition + ": no replacement cart or item removal on backend failure",
    async () => {
      const s = setup("gb", "us", { [condition]: true }),
        before = plain(s.getCart())
      assert.equal((await s.synchronizeCartRegion("us")).status, "error")
      assert.deepEqual(s.getCart(), before)
    }
  )
test("Custom-price items are not silently converted to another currency", async () => {
  const s = setup()
  s.getCart().items[0].is_custom_price = true
  assert.equal((await s.synchronizeCartRegion("us")).status, "unavailable")
  assert.equal(s.calls.filter((c) => c.update).length, 0)
})
for (const status of ["ready", "unavailable", "error"]) {
  test("Add to Cart synchronizes before mutation: " + status, async () => {
    const calls = []
    const api = load("lib/data/cart.ts", {
      "@lib/config": {
        sdk: {
          store: {
            cart: {
              createLineItem: async (...args) => {
                calls.push(["add", ...plain(args)])
                return { cart: { id: "existing" } }
              },
            },
          },
        },
      },
      "@lib/util/medusa-error": {
        __esModule: true,
        default: (e) => {
          throw e
        },
      },
      "@medusajs/types": {},
      "next/cache": { revalidateTag() {} },
      "next/navigation": { redirect() {} },
      "./cookies": {
        getCartId: async () => "existing",
        getAuthHeaders: async () => ({}),
        getCacheTag: async () => "tag",
      },
      "./regions": {},
      "@lib/data/locale-actions": {},
      "./cart-region": {
        synchronizeCartRegion: async (c) => {
          calls.push(["sync", c])
          return status === "ready"
            ? { status, cartId: "existing" }
            : { status, message: "Regional item unavailable" }
        },
      },
    })
    const args = { variantId: "variant", quantity: 2, countryCode: "au" }
    if (status === "ready") await api.addToCart(args)
    else await assert.rejects(api.addToCart(args), /Regional item unavailable/)
    assert.deepEqual(calls[0], ["sync", "au"])
    assert.equal(
      calls.filter((c) => c[0] === "add").length,
      status === "ready" ? 1 : 0
    )
  })
}
function guardHarness(response, { cart = "mismatch", pending = false, pathname = "/us/store" } = {}) {
  let state,
    effect,
    refreshes = 0,
    transition = 0
  const router = {
    refresh() {
      refreshes++
    },
  }
  let n = 0
  let provided
  const module = load("modules/layout/components/cart-region-guard/index.tsx", {
    "@lib/data/cart-region": { synchronizeCartRegion: async () => response },
    "next/navigation": { useRouter: () => router, usePathname: () => pathname },
    react: {
      createContext: () => ({ Provider: "provider" }),
      useContext: () => provided,
      useState: (initial) => {
        const slot = n++
        return [
          slot === 0 ? 0 : state,
          (v) => {
            if (slot === 1) state = typeof v === "function" ? v(state) : v
          },
        ]
      },
      useEffect: (fn) => {
        effect = fn
      },
      useTransition: () => [
        pending,
        (fn) => {
          transition++
          fn()
        },
      ],
    },
  })
  return {
    // What a visitor sees: the page, any notice, and the cart's own contents.
    render(countryCode = "us") {
      n = 0
      const tree = module.default({ countryCode, cart, children: "page" })
      provided = tree.props.value
      const [notice, page] = tree.props.children
      return { status: provided.status, notice, page, cart: module.CartRegionContent({ children: "priced-cart" }) }
    },
    start: () => effect(),
    run: async () => {
      const cleanup = effect()
      await new Promise((r) => setImmediate(r))
      return cleanup
    },
    getRefreshes: () => refreshes,
    getTransition: () => transition,
  }
}
test("the page stays visible while only the cart waits for its new country", async () => {
  const h = guardHarness({ status: "ready", cartId: "existing" })
  const before = h.render()
  assert.equal(before.page, "page")
  assert.ok(!before.notice)
  assert.equal(before.cart.props["data-testid"], "cart-region-pending")
  await h.run()
  assert.equal(h.getRefreshes(), 1)
  assert.equal(h.getTransition(), 1)
  assert.equal(h.render().cart.props.children, "priced-cart")
})
test("old cart prices stay hidden until the refreshed page has arrived", async () => {
  const h = guardHarness({ status: "ready", cartId: "existing" }, { pending: true })
  h.render()
  await h.run()
  assert.equal(h.render().cart.props["data-testid"], "cart-region-pending")
})
test("visits without cart prices to update render unchanged without synchronization", async () => {
  const h = guardHarness({ status: "ready" }, { cart: "ready" })
  assert.equal(h.render().cart.props.children, "priced-cart")
  await h.run()
  assert.equal(h.getRefreshes(), 0)
})
test("a new country never shows the previous country's verified cart", async () => {
  const h = guardHarness({ status: "ready", cartId: "existing" })
  h.render()
  await h.run()
  assert.equal(h.render().status, "ready")
  assert.equal(h.render("gb").cart.props["data-testid"], "cart-region-pending")
})
test("leaving a country ignores its late synchronization result", async () => {
  const h = guardHarness({ status: "ready", cartId: "existing" })
  h.render()
  h.start()()
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(h.getRefreshes(), 0)
  assert.equal(h.render().status, "pending")
})
test("unavailable products show a notice on pages and recovery instead of the cart", async () => {
  const response = { status: "unavailable", message: "Unavailable in US", previousCountry: "gb" }
  const h = guardHarness(response)
  h.render()
  await h.run()
  const shown = h.render()
  assert.equal(shown.page, "page")
  assert.equal(shown.notice.props["data-testid"], "cart-region-notice")
  assert.equal(shown.cart.props["data-testid"], "cart-region-error")
  assert.ok(JSON.stringify(shown.cart).includes('"previousCountry":"gb"'))
  assert.ok(!JSON.stringify(shown.cart).includes("priced-cart"))
  assert.equal(h.getRefreshes(), 0)
  for (const pathname of ["/us/cart", "/us/checkout"]) {
    const page = guardHarness(response, { pathname })
    page.render()
    await page.run()
    assert.ok(!page.render().notice, pathname)
  }
})
test("a cart that no longer exists is treated as empty", async () => {
  const h = guardHarness({ status: "missing", message: "gone" }, { cart: "unknown" })
  h.render()
  await h.run()
  const shown = h.render()
  assert.ok(!shown.notice)
  assert.equal(shown.cart.props.children, "priced-cart")
})
test("only carts with items from another country hold back the cart", async () => {
  const state = async (cookie, cart) => {
    const Layout = load("app/[countryCode]/layout.tsx", {
      "@lib/data/cart": { retrieveCart: async () => cart },
      "@lib/data/cookies": { getCartId: async () => cookie },
      "@modules/layout/components/cart-region-guard": { __esModule: true, default: "guard" },
    }).default
    return (await Layout({ children: "page", params: Promise.resolve({ countryCode: "us" }) })).props.cart
  }
  const region = (iso_2) => ({ countries: [{ iso_2 }] })
  assert.equal(await state(undefined, null), "ready")
  assert.equal(await state("c", { region: region("gb"), items: [] }), "ready")
  assert.equal(await state("c", { region: region("us"), items: [{}] }), "ready")
  assert.equal(await state("c", { region: region("gb"), items: [{}] }), "mismatch")
  assert.equal(await state("c", null), "unknown")
})
