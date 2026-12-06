const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const { execFileSync } = require("node:child_process")
const root = path.resolve(__dirname, "..")

function load(relative, baseline = false) {
  const filename = path.join(root, "src", relative)
  const source = baseline
    ? execFileSync("git", ["show", "8ff44d1:backend/apps/storefront/src/" + relative], { cwd: root, encoding: "utf8" })
    : fs.readFileSync(filename, "utf8")
  const deps = {
    "react/jsx-runtime": require("react/jsx-runtime"),
    react: require("react"),
    "@medusajs/ui": { Container: "div", clx: (...args) => args.flatMap(x => typeof x === "string" ? [x] : x && Object.keys(x).filter(k => x[k])).join(" ") },
    "next/image": { __esModule: true, default: "img" },
    "@modules/common/icons/placeholder-image": { __esModule: true, default: "placeholder" },
    "@lib/util/money": loadUtility("money.ts"),
    "@lib/util/get-percentage-diff": loadUtility("get-percentage-diff.ts"),
  }
  const module = { exports: {} }
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert.ok(name in deps, name); return deps[name] } })
  return module.exports.default
}
function loadUtility(name) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, "src/lib/util", name), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert.equal(name, "./isEmpty"); return loadUtility("isEmpty.ts") } })
  return module.exports
}
function snapshot(value) { return JSON.stringify(value, (key, val) => key === "_owner" || key === "_store" ? undefined : val) }
for (const component of ["line-item-price", "line-item-unit-price"]) {
  test(component + " preserves populated checkout prices and discounts", () => {
    const relative = "modules/common/components/" + component + "/index.tsx"
    const before = load(relative, true), after = load(relative)
    for (const currencyCode of ["usd", "gbp", "aud"])
      for (const style of ["default", "tight"])
        for (const quantity of [1, 3])
          for (const [total, original_total] of [[96.57, 120], [120, 120], [0, 120], [0, 0], [130, 120]]) {
            const props = { item: { total, original_total, quantity }, style, currencyCode }
            assert.equal(snapshot(after(props)), snapshot(before(props)))
          }
  })
  test(component + " handles missing optional totals as zero", () => {
    const render = load("modules/common/components/" + component + "/index.tsx")
    for (const item of [{ quantity: 2 }, { quantity: 2, total: 0 }, { quantity: 2, original_total: 0 }]) {
      const actual = snapshot(render({ item, currencyCode: "usd" }))
      assert.equal(actual, snapshot(render({ item: { total: 0, original_total: 0, ...item }, currencyCode: "usd" })))
      assert.ok(!actual.includes("NaN"))
    }
  })
}
test("thumbnail preserves existing effective classes and image props for all sizes", () => {
  const relative = "modules/products/components/thumbnail/index.tsx"
  const before = load(relative, true), after = load(relative)
  for (const size of [undefined, "small", "medium", "large", "full", "square"])
    for (const isFeatured of [undefined, false, true])
      for (const thumbnail of [undefined, "https://example.invalid/product.png"]) {
        const props = { size, isFeatured, thumbnail, "data-testid": "thumbnail", className: "custom" }
        const a = after(props), b = before(props)
        assert.equal(a.props.className, b.props.className)
        assert.equal(snapshot(a.props.children.type(a.props.children.props)), snapshot(b.props.children.type(b.props.children.props)))
      }
})
