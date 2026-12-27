const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

const source = fs.readFileSync(path.join(__dirname, "../src/modules/layout/templates/nav/currency-selector.tsx"), "utf8")
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText

const helperModule = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/lib/util/country-switch-path.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { module: helperModule, exports: helperModule.exports, URLSearchParams })
const { countrySwitchPath } = helperModule.exports
const guestPages = { publicPath: value => value.replace(/^\/guest(?=\/)/, "") }

function render(pathname, query = "") {
  const calls = []
  const module = { exports: {} }
  const jsx = (type, props) => ({ type, props })
  vm.runInNewContext(code, {
    module, exports: module.exports, console,
    require(name) {
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
      if (name === "react") return { useState: () => [true, () => {}], useTransition: () => [false, fn => fn()] }
      if (name === "next/navigation") return { usePathname: () => pathname, useSearchParams: () => new URLSearchParams(query), useRouter: () => ({ refresh() {} }) }
      if (name === "@lib/data/cart") return { updateRegion: (...args) => { calls.push(args) } }
      if (name === "@lib/util/country-switch-path") return { countrySwitchPath }
      if (name === "@lib/util/guest-pages") return guestPages
      throw new Error(name)
    },
  })
  const tree = module.exports.default({ regions: [] })
  const buttons = []
  function visit(node) {
    if (!node || typeof node !== "object") return
    if (Array.isArray(node)) return node.forEach(visit)
    if (node.type === "button") buttons.push(node)
    visit(node.props?.children)
  }
  visit(tree)
  return { calls, buttons: buttons.slice(-3) }
}

function mobile(pathname, query) {
  const calls = [], module = { exports: {} }, jsx = (type, props) => ({ type, props })
  const source = fs.readFileSync(path.join(__dirname, "../src/modules/layout/components/country-select/index.tsx"), "utf8")
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    module, exports: module.exports,
    require(name) {
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
      if (name === "react") return { useState: () => [undefined, () => {}], useEffect() {}, useMemo: fn => fn() }
      if (name === "next/navigation") return { useParams: () => ({ countryCode: pathname.split("/")[1] }), usePathname: () => pathname, useSearchParams: () => new URLSearchParams(query) }
      if (name === "@lib/data/cart") return { updateRegion: (...args) => calls.push(args) }
      if (name === "@lib/util/country-switch-path") return { countrySwitchPath }
      if (name === "@lib/util/guest-pages") return guestPages
      if (name === "@headlessui/react") return { Listbox: "listbox" }
      if (name === "react-country-flag") return { default: "flag" }
      throw Error(name)
    },
  })
  const tree = module.exports.default({ regions: [], toggleState: { state: false, close() {} } })
  return { calls, change: tree.props.children.props.onChange }
}

for (const from of ["us", "gb", "au"]) {
  for (const selector of ["desktop", "mobile"]) {
    test(`${selector}: ${from} retains active filters, sort and page in every destination`, () => {
      for (const to of ["us", "gb", "au"].filter(country => country !== from)) {
        const query = "category=aging&concern=dark-spots&sortBy=price_desc&page=2&utm_source=bing"
        const expected = "/store?category=aging&concern=dark-spots&sortBy=price_desc&page=2"
        if (selector === "desktop") {
          const view = render(`/${from}/store`, query)
          view.buttons[["us", "au", "gb"].indexOf(to)].props.onClick()
          assert.deepEqual(view.calls, [[to, expected]])
        } else {
          const view = mobile(`/${from}/store`, query)
          view.change({ country: to })
          assert.deepEqual(view.calls, [[to, expected]])
        }
      }
    })
  }
}

test("switching encodes nested/ampersand filter values once and retains category listing context", () => {
  const result = countrySwitchPath("/au/store", new URLSearchParams("category=kp-%26-strawberry-legs&concern=sensitive-skin%2Fbarrier-repair%2Fdry-skin"))
  const query = new URL(result, "https://example.test").searchParams
  assert.equal(query.get("category"), "kp-&-strawberry-legs")
  assert.equal(query.get("concern"), "sensitive-skin/barrier-repair/dry-skin")
  assert.ok(!result.includes("%2526"))
  assert.equal(countrySwitchPath("/gb/categories/acne", new URLSearchParams("sortBy=price_asc&page=2")), "/categories/acne?sortBy=price_asc&page=2")
})

test("invalid or repeated selections are not carried and unrelated flows retain their original path behavior", () => {
  for (const query of ["category=acne&category=aging", "category=%20&concern=%00", "sortBy=invalid&page=0", "page=1abc", "page=99999999999999999999"]) {
    assert.equal(countrySwitchPath("/us/store", new URLSearchParams(query)), "/store")
  }
  assert.equal(countrySwitchPath("/us/account", new URLSearchParams("redirect=/us/checkout&step=address")), "/account")
  assert.equal(countrySwitchPath("/us/products/cleanser", new URLSearchParams("v_id=variant")), "/products/cleanser")
})

for (const from of ["us", "gb", "au"]) {
  for (const suffix of ["", "/", "/products/us-cleanser", "/categories/skin-care/cleansers", "/store", "/blog", "/blog/au-guide", "/cart", "/checkout", "/account", "/about"]) {
    test(`country selector replaces ${from} prefix on ${suffix || "home"}`, () => {
      for (const [index, to] of ["us", "au", "gb"].entries()) {
        const { calls, buttons } = render(`/${from}${suffix}`)
        buttons[index].props.onClick()
        if (from === to) assert.equal(calls.length, 0)
        else {
          assert.deepEqual(calls, [[to, suffix]])
          assert.equal(`/${calls[0][0]}${calls[0][1]}`, `/${to}${suffix}`)
        }
      }
    })
  }
}
