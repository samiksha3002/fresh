const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const { execFileSync } = require("node:child_process")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "..")
const app = path.join(root, "backend/apps/storefront")
const localRequire = createRequire(path.join(app, "package.json"))
const ts = localRequire("typescript")
const { NextRequest } = localRequire("next/server")
const base = "5083ab49bab1edb83f811505465ad8bbf1b376f4"
const original = file => execFileSync("git", ["show", `${base}:${file}`], { cwd: root, maxBuffer: 32 * 1024 * 1024 })
const files = execFileSync("git", ["ls-tree", "-r", "--name-only", base], { cwd: root, encoding: "utf8" }).trim().split("\n")
const protectedFile = file =>
  file.startsWith("backend/apps/backend/data/") ||
  file.startsWith("backend/apps/backend/src/modules/") ||
  file.startsWith("backend/apps/backend/src/migration-scripts/") ||
  file.startsWith("backend/apps/storefront/src/lib/data/") ||
  file.startsWith("backend/apps/storefront/src/modules/products/") ||
  file.startsWith("backend/apps/storefront/src/modules/cart/") ||
  file.startsWith("backend/apps/storefront/src/modules/checkout/") ||
  file.startsWith("backend/apps/storefront/src/app/[countryCode]/") ||
  file.startsWith("backend/apps/storefront/public/")
let protectedCount = 0
for (const file of files.filter(protectedFile)) {
  const content = fs.readFileSync(path.join(root, file))
  // Git's Windows checkout converts text to CRLF; compare repository bytes.
  const normalized = content.includes(0) ? content : Buffer.from(content.toString().replace(/\r\n/g, "\n"))
  assert.ok(normalized.equals(original(file)), `Protected commerce file changed: ${file}`)
  protectedCount++
}
const middlewareFile = "backend/apps/storefront/src/middleware.ts"
function load(source, env) {
  const module = { exports: {} }
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: localRequire,
    process: { env }, crypto: { randomUUID: () => "fixed-regression-cache-id" } })
  return module.exports.middleware
}
let routingCases = 0
for (const env of [{}, { NEXT_PUBLIC_DEFAULT_REGION: "au", NEXT_PUBLIC_SUPPORTED_COUNTRIES: "us,au,gb" },
  { NEXT_PUBLIC_DEFAULT_REGION: "zz", NEXT_PUBLIC_SUPPORTED_COUNTRIES: "gb,us" }]) {
  const before = load(original(middlewareFile).toString(), env)
  const after = load(fs.readFileSync(path.join(root, middlewareFile), "utf8"), env)
  for (const pathname of ["/", "/us", "/au/store?sort=price_asc", "/gb/cart", "/us/checkout", "/checkout?step=payment",
    "/products/cleanser", "/us/products/cleanser", "/de/categories/skin", "/account", "/api/testimonials", "/_next/static/chunk.js", "/image.jpg"]) {
    for (const country of ["us", "au", "gb", "zz"]) for (const cookie of ["", "_medusa_cache_id=existing-cache"]) {
      const request = () => new NextRequest(`https://shop.example${pathname}`, { headers: { "x-vercel-ip-country": country, cookie } })
      const a = before(request()), b = after(request())
      assert.equal(b.status, a.status, pathname)
      assert.deepEqual([...b.headers.entries()], [...a.headers.entries()], pathname)
      routingCases++
    }
  }
}
const backendFile = "backend/apps/backend/src/api/middlewares.ts"
const before = original(backendFile).toString()
const after = fs.readFileSync(path.join(root, backendFile), "utf8").replace(/\r\n/g, "\n")
assert.equal(after.slice(after.indexOf('    {\n      matcher: "/store/carts/*"')), before.slice(before.indexOf('    {\n      matcher: "/store/carts/*"')))
assert.ok(!after.includes('matcher: "/store/*"'))
for (const appName of ["backend", "storefront"]) {
  const file = `backend/apps/${appName}/package.json`
  const a = JSON.parse(original(file)), b = JSON.parse(fs.readFileSync(path.join(root, file)))
  for (const group of ["dependencies", "devDependencies"]) for (const [name, version] of Object.entries(a[group] || {})) {
    assert.equal(b[group][name], version, `Existing dependency changed: ${name}`)
  }
}
console.log(JSON.stringify({ protectedFilesUnchanged: protectedCount, commerceRoutingCasesPassed: routingCases,
  cartMiddlewareUnchanged: true, existingDirectDependencyVersionsUnchanged: true }, null, 2))
