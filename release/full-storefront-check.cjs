// Full application build and read-only commerce smoke check. Blog responses are
// fixtures; commerce GETs use the live Store API. Mutating proxy requests fail.
const fs = require("node:fs")
const path = require("node:path")
const http = require("node:http")
const assert = require("node:assert/strict")
const { spawn } = require("node:child_process")
const { createRequire } = require("node:module")
const root = path.resolve(__dirname, "..")
const app = path.join(root, "backend/apps/storefront")
const localRequire = createRequire(path.join(app, "package.json"))
const next = localRequire.resolve("next/dist/bin/next")
let key = process.env.BLOG_VERIFY_PUBLISHABLE_KEY
// Read only the public storefront key; never load a backend environment file.
if (!key) for (const filename of [".env.local", ".env"]) {
  const source = path.join("C:/Users/hp/fresh/backend/apps/storefront", filename)
  if (!fs.existsSync(source)) continue
  key = fs.readFileSync(source, "utf8").match(/^NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY\s*=\s*["']?([^\r\n"']+)/m)?.[1]?.trim()
  if (key) break
}
assert.ok(key, "A public Store API key is required")
const upstream = "https://fresh-rmed.onrender.com"
const requests = [], denied = []
let nextServer, buildOutput = "", serverOutput = ""
const post = { id: "blog_release_fixture", title: "Release verification story", slug: "release-verification-story",
  excerpt: "A local release fixture.", content: "## A simple routine\n\nThoughtful daily care.", author: "Kovea Editorial",
  cover_image_url: null, cover_image_alt: null, category: null, tags: [], seo_title: null, meta_description: null,
  status: "published", created_at: "2026-12-02T00:00:00Z", updated_at: "2026-12-02T00:00:00Z", published_at: "2026-12-02T00:00:00Z" }
const proxy = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost")
  if (req.method !== "GET" || !url.pathname.startsWith("/store/")) {
    denied.push(`${req.method} ${url.pathname}`); res.statusCode = 405; return res.end()
  }
  requests.push(url.pathname)
  res.setHeader("Content-Type", "application/json")
  if (url.pathname === "/store/blog-posts") return res.end(JSON.stringify({ blog_posts: [post], count: 1 }))
  if (url.pathname === `/store/blog-posts/${post.slug}`) return res.end(JSON.stringify({ blog_post: post }))
  if (url.pathname.startsWith("/store/blog-posts/")) { res.statusCode = 404; return res.end("{}") }
  try {
    const response = await fetch(upstream + url.pathname + url.search, {
      headers: { "x-publishable-api-key": key }, signal: AbortSignal.timeout(30000), redirect: "error",
    })
    res.statusCode = response.status
    res.end(await response.text())
  } catch { res.statusCode = 502; res.end('{"message":"Verification upstream unavailable"}') }
})
const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", resolve))
const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
async function main() {
  await listen(proxy)
  const origin = `http://127.0.0.1:${proxy.address().port}`
  const env = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    MEDUSA_BACKEND_URL: origin, NEXT_PUBLIC_MEDUSA_BACKEND_URL: origin,
    NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY: key, NEXT_PUBLIC_BASE_URL: "https://www.koveatouch.com" }
  if (!process.argv.includes("--smoke-only")) await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [next, "build"], { cwd: app, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
    child.stdout.on("data", b => { buildOutput += b }); child.stderr.on("data", b => { buildOutput += b })
    child.on("error", reject)
    child.on("exit", code => {
      fs.writeFileSync(path.join(__dirname, "full-storefront-build.log"), buildOutput.replaceAll(key, "[PUBLIC_KEY_REDACTED]"))
      code === 0 ? resolve() : reject(Error(`Full storefront build exited ${code}; see release/full-storefront-build.log`))
    })
  })
  console.log(process.argv.includes("--smoke-only") ? "Checking the previously successful full production build" : "Full storefront production build passed")
  const socket = http.createServer(); await listen(socket); const port = socket.address().port
  await new Promise(resolve => socket.close(resolve))
  nextServer = spawn(process.execPath, [next, "start", "-p", String(port), "-H", "127.0.0.1"], { cwd: app, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
  nextServer.stdout.on("data", b => { serverOutput += b }); nextServer.stderr.on("data", b => { serverOutput += b })
  for (let i = 0; i < 120; i++) {
    try { await fetch(`http://127.0.0.1:${port}/favicon.ico`); break } catch {}
    if (i === 119) throw Error("Full storefront server did not start")
    await pause(250)
  }
  const productResponse = await fetch(upstream + "/store/products?limit=1", { headers: { "x-publishable-api-key": key } })
  assert.equal(productResponse.status, 200)
  const { products } = await productResponse.json()
  const checks = []
  for (const route of ["/us/store", "/au/store", "/gb/store", `/us/products/${encodeURIComponent(products[0].handle)}`,
    "/us/cart", "/us/checkout", "/us/blog", `/us/blog/${post.slug}`, "/sitemap.xml"]) {
    const response = await fetch(`http://127.0.0.1:${port}${route}`, { redirect: "manual", signal: AbortSignal.timeout(90000), headers: { "User-Agent": "Googlebot" } })
    const html = await response.text()
    const emptyCheckout = route === "/us/checkout"
    checks.push({ route, status: response.status, redirect: response.headers.get("location"),
      ...(emptyCheckout ? { expectation: "404 without a cart, matching the unchanged live checkout source" } : {}) })
    if (emptyCheckout) assert.equal(response.status, 404, "Empty checkout must retain the live notFound behavior")
    else {
      assert.ok(response.status < 400, `Smoke check failed: ${route} (${response.status})`)
      assert.ok(!html.includes('"digest":"'), `Rendering error: ${route}`)
    }
  }
  assert.deepEqual(denied, [])
  const result = { build: "passed", checks, liveCommerceRequests: requests.length, deniedWrites: denied.length,
    limitation: "Blog API is a local fixture. No cart creation, payment, order placement or production writes were performed." }
  fs.writeFileSync(path.join(__dirname, "full-storefront-results.json"), JSON.stringify(result, null, 2) + "\n")
  console.log(JSON.stringify(result, null, 2))
}
main().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(() => {
  nextServer?.kill()
  proxy.closeAllConnections(); proxy.close()
  fs.writeFileSync(path.join(__dirname, "full-storefront-runtime.log"), serverOutput.replaceAll(key, "[PUBLIC_KEY_REDACTED]"))
})
