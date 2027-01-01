// Build the actual blog routes in an isolated Next app. All API traffic stays on
// loopback; no environment files, credentials, app build output or DB are used.
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const http = require("node:http")
const { spawn } = require("node:child_process")
const assert = require("node:assert/strict")
const app = path.resolve(__dirname, "..")
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kovea-blog-next-"))
const requests = [], results = []
let serverProcess, outage = false, mockOrigin, serverOutput = ""
const rows = Array.from({ length: 13 }, (_, index) => ({
  id: `blog_${index}`, title: index ? `Story ${index}` : "Thoughtful skin care", slug: index ? `story-${index}` : "thoughtful-skin-care",
  excerpt: "A considered daily ritual.", content: '## Your routine\n\nRead about [our cleanser](/products/gentle-cleanser).\n\n<script>alert("unsafe")</script>',
  author: "Kovea Editorial", category: "Routines", tags: ["skin", "care"], cover_image_url: null, cover_image_alt: "Skincare ritual",
  seo_title: index ? `Story ${index} | Kovea Touch` : "A thoughtful ritual | Kovea Touch", meta_description: "A guide to thoughtful daily care.", status: "published",
  created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-02T00:00:00.000Z", published_at: "2026-12-02T00:00:00.000Z",
}))
const mock = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost")
  requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), authorization: req.headers.authorization, key: req.headers["x-publishable-api-key"] })
  res.setHeader("Content-Type", "application/json")
  const send = value => res.end(JSON.stringify(value))
  if (outage && url.pathname.startsWith("/store/blog-posts")) { res.statusCode = 503; return send({ message: "PRIVATE_BACKEND_DIAGNOSTIC" }) }
  if (url.pathname === "/store/regions") return send({ regions: [{ id: "region", name: "Fixture region", currency_code: "usd", countries: [{ iso_2: "us" }, { iso_2: "au" }] }] })
  if (url.pathname === "/store/product-categories") return send({ product_categories: [], count: 0 })
  if (url.pathname === "/store/products") return send({ products: [{ id: "p1", title: "Gentle Cleanser", handle: "gentle-cleanser", status: "published", thumbnail: null, variants: [] }], count: 1 })
  if (url.pathname === "/store/blog-posts") {
    const published = rows.filter(post => post.status === "published")
    const offset = Number(url.searchParams.get("offset") || 0), limit = Number(url.searchParams.get("limit") || 12)
    return send({ blog_posts: published.slice(offset, offset + limit), count: published.length })
  }
  if (url.pathname.startsWith("/store/blog-posts/")) {
    const post = rows.find(post => post.slug === url.pathname.split("/").at(-1) && post.status === "published")
    if (!post) { res.statusCode = 404; return send({ message: "Blog post not found" }) }
    return send({ blog_post: post })
  }
  res.statusCode = 500
  send({ message: `Unmocked request: ${url.pathname}` })
})
function write(file, content) { const target = path.join(temp, file); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, content) }
function run(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), ...args], { cwd: temp, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
    let output = ""
    child.stdout.on("data", b => { output += b }); child.stderr.on("data", b => { output += b })
    child.on("error", reject)
    child.on("exit", code => code === 0 ? resolve(output) : reject(Error(output)))
  })
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function main() {
  await new Promise(resolve => mock.listen(0, "127.0.0.1", resolve))
  mockOrigin = `http://127.0.0.1:${mock.address().port}`
  rows[0].cover_image_url = `${mockOrigin}/cover.jpg`
  fs.symlinkSync(path.join(app, "node_modules"), path.join(temp, "node_modules"), "junction")
  for (const folder of ["lib", "modules/blog", "modules/common/components/localized-client-link", "modules/products/components/product-preview", "styles"]) fs.cpSync(path.join(app, "src", folder), path.join(temp, "src", folder), { recursive: true })
  fs.cpSync(path.join(app, "src/app/[countryCode]/(main)/blog"), path.join(temp, "src/app/[countryCode]/(main)/blog"), { recursive: true })
  fs.cpSync(path.join(app, "src/app/guest/[countryCode]/(main)/blog"), path.join(temp, "src/app/guest/[countryCode]/(main)/blog"), { recursive: true })
  // Shared pages with a refresh window short enough to observe here.
  for (const file of ["page.tsx", "[slug]/page.tsx"]) {
    const target = path.join(temp, "src/app/guest/[countryCode]/(main)/blog", file), source = fs.readFileSync(target, "utf8")
    assert.match(source, /^export const revalidate = 3600$/m)
    fs.writeFileSync(target, source.replace(/^export const revalidate = 3600$/m, "export const revalidate = 1"))
  }
  const renderFile = path.join(temp, "src/lib/util/guest-render.ts")
  fs.writeFileSync(renderFile, fs.readFileSync(renderFile, "utf8").replace("GUEST_CACHE_SECONDS = 3600", "GUEST_CACHE_SECONDS = 1"))
  for (const file of ["src/app/sitemap.ts", "src/middleware.ts", "tsconfig.json", "tailwind.config.js", "postcss.config.js"]) {
    fs.mkdirSync(path.dirname(path.join(temp, file)), { recursive: true }); fs.copyFileSync(path.join(app, file), path.join(temp, file))
  }
  // Same sitemap, with a refresh window short enough to observe here.
  const sitemapFile = path.join(temp, "src/app/sitemap.ts"), sitemapSource = fs.readFileSync(sitemapFile, "utf8")
  assert.match(sitemapSource, /^export const revalidate = 3600$/m)
  fs.writeFileSync(sitemapFile, sitemapSource.replace(/^export const revalidate = 3600$/m, "export const revalidate = 1"))
  write("package.json", JSON.stringify({ private: true, dependencies: { next: "15.3.9", react: "19.0.5", "react-dom": "19.0.5" } }))
  write("next.config.js", 'module.exports = { experimental: { cpus: 2 }, typescript: { ignoreBuildErrors: true }, eslint: { ignoreDuringBuilds: true } }')
  write("src/app/layout.tsx", 'import "styles/globals.css"; export default function Layout({children}:any){return <html><body>{children}</body></html>}')
  write("src/app/[countryCode]/(main)/layout.tsx", 'export default function Layout({children}:any){return <main>{children}</main>}')
  write("src/app/guest/[countryCode]/layout.tsx", 'export const dynamic = "force-static"; export const revalidate = 1; export default function Layout({children}:any){return children}')
  write("src/app/guest/[countryCode]/(main)/layout.tsx", 'export { default } from "app/[countryCode]/(main)/layout"')
  const env = { ...process.env, MEDUSA_BACKEND_URL: mockOrigin, NEXT_PUBLIC_MEDUSA_BACKEND_URL: mockOrigin, NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY: "pk_local_blog_fixture", NEXT_PUBLIC_DEFAULT_REGION: "us", NEXT_PUBLIC_SUPPORTED_COUNTRIES: "us,au", NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production" }
  console.log("Building actual blog routes with loopback API fixturesâ€¦")
  await run(["build"], env)
  results.push("Isolated production Next build passed")
  const portServer = http.createServer()
  await new Promise(resolve => portServer.listen(0, "127.0.0.1", resolve))
  const port = portServer.address().port
  await new Promise(resolve => portServer.close(resolve))
  // Rewrites to the shared pages must stay on the host the server knows itself by.
  const origin = `http://localhost:${port}`
  serverProcess = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-p", String(port), "-H", "localhost"], { cwd: temp, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
  serverProcess.stdout.on("data", b => { serverOutput += b }); serverProcess.stderr.on("data", b => { serverOutput += b })
  for (let attempt = 0; attempt < 80; attempt++) {
    try { const response = await fetch(`${origin}/us/blog`); if (response.ok) break } catch {}
    if (attempt === 79) throw Error(`Next server did not start: ${serverOutput}`)
    await delay(250)
  }
  const get = async url => { const response = await fetch(origin + url, { headers: { "User-Agent": "Googlebot" }, redirect: "manual" }); return { status: response.status, location: response.headers.get("location"), html: await response.text() } }
  const countryRedirect = await get("/blog?page=2")
  assert.equal(countryRedirect.status, 307)
  const redirected = new URL(countryRedirect.location, origin)
  assert.equal(redirected.pathname + redirected.search, "/us/blog?page=2")
  assert.ok(["127.0.0.1", "localhost"].includes(redirected.hostname))
  for (const country of ["us", "au"]) {
    const listing = await get(`/${country}/blog`)
    assert.equal(listing.status, 200)
    assert.ok(listing.html.includes("Thoughtful skin care"))
    assert.ok(listing.html.includes(`href="/${country}/blog?page=2"`))
    assert.ok(listing.html.includes(`href="https://www.koveatouch.com/${country}/blog"`))
    const detail = await get(`/${country}/blog/thoughtful-skin-care`)
    assert.equal(detail.status, 200)
    assert.ok(detail.html.includes(`href="/${country}/products/gentle-cleanser"`))
    assert.ok(detail.html.includes('property="og:type" content="article"'))
    assert.ok(detail.html.includes('name="description" content="A guide to thoughtful daily care."'))
    assert.ok(detail.html.includes('alt="Skincare ritual"'))
    assert.ok(detail.html.includes("&lt;script&gt;"))
    assert.ok(!detail.html.includes('<script>alert("unsafe")'))
    const json = detail.html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)
    assert.ok(json)
    assert.equal(JSON.parse(json[1])["@type"], "BlogPosting")
    assert.equal(JSON.parse(json[1]).url, `https://www.koveatouch.com/${country}/blog/thoughtful-skin-care`)
  }
  results.push("Country routes, safe HTML, product links, cover images, canonical/OG metadata and BlogPosting passed")
  const second = await get("/au/blog?page=2")
  assert.equal(second.status, 200)
  assert.ok(second.html.includes("Story 12"))
  assert.ok(second.html.includes('href="https://www.koveatouch.com/au/blog?page=2"'))
  const unsupportedCountry = await get("/zz/blog")
  assert.equal(unsupportedCountry.status, 308)
  assert.equal(new URL(unsupportedCountry.location, origin).pathname, "/us/blog")
  const invalidPage = await get("/au/blog?page=-1")
  assert.ok(invalidPage.status === 404 || (invalidPage.status === 200 && invalidPage.html.includes('content="noindex"')))
  const sitemap = await get("/sitemap.xml")
  assert.equal(sitemap.status, 200)
  assert.ok(sitemap.html.includes("https://www.koveatouch.com/au/blog/story-12"))
  assert.ok(sitemap.html.includes("https://www.koveatouch.com/us/products/gentle-cleanser"))
  assert.ok(!sitemap.html.includes("/zz/"))
  results.push("Pagination, invalid countries/pages and complete regional sitemap passed")
  // The first visit after the window refreshes the saved copy for the next one.
  const refreshed = async url => { for (let visit = 0; visit < 3; visit++) { await delay(1500); await get(url) } return get(url) }
  rows[0].status = "draft"
  const hidden = await refreshed("/au/blog/thoughtful-skin-care")
  assert.equal(hidden.status, 404)
  assert.ok(hidden.html.includes('content="noindex"'))
  assert.ok(!hidden.html.includes('type="application/ld+json"'))
  assert.ok(!(await refreshed("/au/blog")).html.includes("Thoughtful skin care"))
  rows[0].status = "archived"
  assert.equal((await get("/au/blog/thoughtful-skin-care")).status, 404)
  assert.equal((await get("/au/blog/missing")).status, 404)
  assert.ok(!(await refreshed("/sitemap.xml")).html.includes("/blog/thoughtful-skin-care"))
  results.push("Draft/archived/missing articles return 404/noindex; unpublishing removes pages and sitemap entries at the next refresh")
  rows.forEach(row => { row.status = "archived" })
  const empty = await refreshed("/au/blog")
  assert.equal(empty.status, 200)
  assert.ok(empty.html.includes("Our journal is taking shape"))
  outage = true
  // Visitors keep the last complete page while the backend is down.
  const kept = await refreshed("/au/blog")
  assert.equal(kept.status, 200)
  assert.ok(kept.html.includes("Our journal is taking shape"))
  // A page that was never saved is still rendered live and fails visibly.
  const failed = await get("/au/blog?page=2")
  // The listing's loading boundary can already have sent HTTP 200 before a
  // server error. Next marks the streamed error and renders our retry boundary.
  assert.ok(failed.status >= 500 || (failed.status === 200 && /data-dgst=|\\"digest\\":/.test(failed.html)))
  assert.ok(!failed.html.includes("Our journal is taking shape"))
  assert.ok(!failed.html.includes("PRIVATE_BACKEND_DIAGNOSTIC"))
  // A failed refresh keeps serving the last complete sitemap.
  const outageSitemap = await refreshed("/sitemap.xml")
  assert.equal(outageSitemap.status, 200)
  assert.ok(outageSitemap.html.includes("https://www.koveatouch.com/us/products/gentle-cleanser"))
  results.push("Empty collection and API outage behavior passed without exposing backend diagnostics")
  const blogCalls = requests.filter(request => request.path.startsWith("/store/blog-posts"))
  assert.ok(blogCalls.length)
  assert.ok(blogCalls.every(request => request.key === "pk_local_blog_fixture" && request.authorization === undefined))
  assert.ok(!requests.some(request => request.path.startsWith("/admin")))
  results.push("All blog requests used the public publishable key with no admin/customer credentials")
  console.log(results.map(result => `PASS ${result}`).join("\n"))
  console.log(`Temporary build: ${temp}`)
}
main().catch(error => { console.error(error); if (serverOutput) console.error(serverOutput.slice(-3000)); process.exitCode = 1 }).finally(async () => {
  if (serverProcess) serverProcess.kill()
  await new Promise(resolve => mock.close(resolve))
})
