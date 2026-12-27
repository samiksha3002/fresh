const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
const jsx = (type, props) => ({ type, props })
function load(file, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, URL, ...globals,
    require(name) {
      if (name in mocks) return mocks[name]
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
      return { __esModule: true, default: name }
    },
  })
  return module.exports.default
}
function nodes(tree) {
  if (!tree || typeof tree !== "object") return []
  if (Array.isArray(tree)) return tree.flatMap(nodes)
  return [tree, ...nodes(tree.props?.children)]
}
test("floating controls track actual cart-bar height, resizing and transition unmount", () => {
  const properties = new Map()
  let resize, observed, disconnected = false
  const Mobile = load("modules/products/components/product-actions/mobile-actions.tsx", {
    react: { useMemo: fn => fn(), useCallback: fn => fn, useRef: () => ({ current: null }) },
    "next/dynamic": { __esModule: true, default: () => "options-dialog" }, "@headlessui/react": { Dialog: { Panel: "panel" }, Transition: { Child: "transition-child" } },
    "@medusajs/ui": { Button: "button", clx: () => "" },
    "@lib/hooks/use-toggle-state": { __esModule: true, default: () => ({ state: false }) },
    "@lib/util/get-product-price": { getProductPrice: () => ({}) },
    "@lib/util/product": { isSimpleProduct: () => true },
  }, {
    document: { documentElement: { style: {
      setProperty: (key, value) => properties.set(key, value),
      removeProperty: key => properties.delete(key),
    } } },
    ResizeObserver: class {
      constructor(callback) { resize = callback }
      observe(element) { observed = element }
      disconnect() { disconnected = true }
    },
  })
  const tree = Mobile({ product: { variants: [] }, options: {}, show: true })
  const actions = nodes(tree).find(node => node.props?.["data-testid"] === "mobile-actions")
  let height = 109
  const element = { getBoundingClientRect: () => ({ height }) }
  actions.props.ref(element)
  assert.equal(observed, element)
  assert.equal(properties.get("--mobile-cart-height"), "109px")
  height = 157
  resize()
  assert.equal(properties.get("--mobile-cart-height"), "157px")
  actions.props.ref(null)
  assert.equal(disconnected, true)
  assert.equal(properties.has("--mobile-cart-height"), false)
  assert.equal(actions.props.ref(null), undefined)
})
test("support controls use mobile document flow and retain desktop offsets", () => {
  for (const [component, desktop] of [["whatsapp-popup", "lg:bottom-6"], ["consultation-popup", "lg:bottom-[98px]"], ["analytics-consent", "lg:bottom-3"]]) {
    const source = fs.readFileSync(path.join(root, `modules/common/components/${component}/index.tsx`), "utf8")
    assert.ok(source.includes('className="relative lg:fixed'), component)
    assert.ok(source.includes(desktop), component)
  }
  const layout = fs.readFileSync(path.join(root, "app/layout.tsx"), "utf8")
  assert.ok(layout.includes('data-testid="storefront-support"'))
  assert.ok(layout.includes("pb-[calc(1rem+var(--mobile-cart-height,0px))]"))
})
for (const [country, label] of [["us", "USD $"], ["gb", "GBP £"], ["au", "AUD A$"]]) {
  test(`${country}: layout passes route country to footer; badge is ${label}`, async () => {
    const Footer = load("modules/layout/templates/footer/index.tsx", { "@lib/business-contact": { businessContact: {} } })
    const tree = await Footer({ countryCode: country })
    const badge = nodes(tree).find(node => node.props?.["data-testid"] === "footer-currency")
    assert.equal(badge.props.children, label)
    const Layout = load("app/[countryCode]/(main)/layout.tsx", {
      "@lib/data/cart": { retrieveCart: async () => null },
      "@lib/data/customer": { retrieveCustomer: async () => null },
      "@lib/util/env": { getBaseURL: () => "https://www.koveatouch.com" },
    })
    const layout = await Layout({ children: "content", params: Promise.resolve({ countryCode: country }) })
    assert.equal(nodes(layout).find(node => node.type === "@modules/layout/templates/footer").props.countryCode, country)
  })
}
