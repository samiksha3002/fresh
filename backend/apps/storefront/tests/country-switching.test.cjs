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

function render(pathname) {
  const calls = []
  const module = { exports: {} }
  const jsx = (type, props) => ({ type, props })
  vm.runInNewContext(code, {
    module, exports: module.exports, console,
    require(name) {
      if (name === "react/jsx-runtime") return { jsx, jsxs: jsx }
      if (name === "react") return { useState: () => [true, () => {}], useTransition: () => [false, fn => fn()] }
      if (name === "next/navigation") return { usePathname: () => pathname, useRouter: () => ({ refresh() {} }) }
      if (name === "@lib/data/cart") return { updateRegion: (...args) => { calls.push(args) } }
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
