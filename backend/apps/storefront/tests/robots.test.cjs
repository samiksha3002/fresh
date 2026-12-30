const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm")
const ts = require("typescript")
const module_ = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.resolve(__dirname, "../src/app/robots.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, { module: module_, exports: module_.exports })
const { rules } = module_.exports.default()
// RFC 9309: the longest matching rule wins, and allow wins a tie.
const matches = (rule, url) => new RegExp(`^${rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}`).test(url)
const longest = (list, url) => Math.max(-1, ...[list].flat().filter(rule => matches(rule, url)).map(rule => rule.length))
const allowed = url => longest(rules.allow, url) >= longest(rules.disallow, url)
test("search engines may read the sign-in page but no private account, cart or order page", () => {
  for (const url of ["/us", "/us/account", "/gb/account", "/au/account", "/us/store", "/us/how-to-order", "/us/track-order"]) assert.equal(allowed(url), true, url)
  for (const url of ["/us/account/orders", "/us/account/profile", "/us/account/orders/details/order_1", "/us/account?redirect=/us/checkout", "/us/cart", "/gb/checkout", "/us/order/order_1/confirmed", "/api/cart", "/account"]) assert.equal(allowed(url), false, url)
})
