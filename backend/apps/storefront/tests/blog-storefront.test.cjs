const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const { createRequire } = require("node:module")
const ts = require("typescript")
const React = require("react")
const { renderToStaticMarkup } = require("react-dom/server")
const root = path.resolve(__dirname, "../src")
const routeRoot = "app/[countryCode]/(main)/blog/"
const normal = value => JSON.parse(JSON.stringify(value))
const article = (changes = {}) => ({
  id: "blog_1", title: "Thoughtful skin care", slug: "thoughtful-skin-care", excerpt: "A considered daily ritual.",
  content: "## Your routine\n\nDiscover [our cleanser](/products/gentle-cleanser).", author: "Kovea Editorial",
  cover_image_url: "https://example.com/cover.jpg", cover_image_alt: "A daily skincare ritual", category: "Routines", tags: ["skin", "care"],
  seo_title: "A thoughtful ritual | Kovea Touch", meta_description: "A guide to thoughtful daily care.", status: "published",
  created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-02T00:00:00.000Z", published_at: "2026-12-02T00:00:00.000Z", ...changes,
})

function fixture({ fetcher, products, overrides = {} } = {}) {
  const calls = [], productCalls = [], cache = new Map()
  const dependencies = {
    "server-only": {},
    "@lib/config": { sdk: { client: { fetch: async (url, options) => {
      calls.push({ url, options })
      return fetcher ? fetcher(url, options) : url === "/store/regions" ? { regions: [{ id: "region", countries: [{ iso_2: "us" }, { iso_2: "gb" }, { iso_2: "au" }] }] } : url === "/store/blog-posts" ? { blog_posts: [article()], count: 1 } : { blog_post: article() }
    } } } },
    "@lib/data/products": { listProducts: async input => { productCalls.push(input); if (products instanceof Error) throw products; return { response: { products: products || [] } } } },
    "next/navigation": { notFound: () => { throw Error("NEXT_NOT_FOUND") }, useParams: () => ({ countryCode: "au" }), unstable_rethrow: error => { if (error?.digest === "DYNAMIC_SERVER_USAGE") throw error } },
    "next/link": { __esModule: true, default: ({ children, prefetch, ...props }) => React.createElement("a", props, children) },
    "next/image": { __esModule: true, default: ({ priority, unoptimized, onError, ...props }) => React.createElement("img", props) },
    "@modules/blog/components/related-products": { __esModule: true, default: () => null },
    ...overrides,
  }
  function load(relative) {
    let filename = path.resolve(root, relative)
    if (!path.extname(filename)) {
      if (fs.existsSync(filename) && fs.statSync(filename).isDirectory()) filename = path.join(filename, "index.tsx")
      else filename += fs.existsSync(filename + ".ts") ? ".ts" : ".tsx"
    }
    if (filename.endsWith(".json")) return JSON.parse(fs.readFileSync(filename, "utf8"))
    if (cache.has(filename)) return cache.get(filename).exports
    const module = { exports: {} }
    cache.set(filename, module)
    const localRequire = createRequire(filename)
    const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), { fileName: filename, compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
    } }).outputText
    vm.runInNewContext(code, { module, exports: module.exports, URL, URLSearchParams, AbortSignal, console, process: { env: {} }, require(name) {
      if (name.endsWith(".module.css")) return { __esModule: true, default: {} }
      if (Object.hasOwn(dependencies, name)) return dependencies[name]
      if (name.startsWith("@lib/")) return load("lib/" + name.slice(5))
      if (name.startsWith("@modules/")) return load("modules/" + name.slice(9))
      if (name.startsWith(".")) return load(path.relative(root, path.resolve(path.dirname(filename), name)))
      return localRequire(name)
    } }, { filename })
    return module.exports
  }
  return { load, calls, productCalls }
}

test("public reads use bounded, uncached Store API requests without customer/admin auth", async () => {
  const f = fixture(), api = f.load("lib/data/blog.ts")
  await api.listBlogPosts(12)
  await api.retrieveBlogPost("thoughtful-skin-care")
  assert.equal(f.calls[0].url, "/store/blog-posts")
  assert.deepEqual(normal(f.calls[0].options.query), { limit: 12, offset: 12 })
  for (const { url, options } of f.calls) {
    assert.ok(url.startsWith("/store/blog-posts"))
    assert.equal(options.cache, "no-store")
    assert.equal(options.headers, undefined)
    assert.ok(options.signal instanceof AbortSignal)
  }
})

test("unpublishing takes effect on the next read and invalid slugs never reach the API", async () => {
  let status = "published"
  const f = fixture({ fetcher: () => ({ blog_post: article({ status }) }) }), api = f.load("lib/data/blog.ts")
  assert.equal((await api.retrieveBlogPost("thoughtful-skin-care")).title, article().title)
  status = "draft"
  assert.equal(await api.retrieveBlogPost("thoughtful-skin-care"), null)
  status = "archived"
  assert.equal(await api.retrieveBlogPost("thoughtful-skin-care"), null)
  const count = f.calls.length
  for (const slug of ["../admin", "invalid/slug", "Bad Slug", "", "x".repeat(201)]) assert.equal(await api.retrieveBlogPost(slug), null)
  assert.equal(f.calls.length, count)
})

test("404 is missing; outages and malformed responses are errors without private diagnostics", async () => {
  const missing = fixture({ fetcher: () => { throw { status: 404 } } }).load("lib/data/blog.ts")
  assert.equal(await missing.retrieveBlogPost("missing"), null)
  for (const fetcher of [() => { throw Error("private connection secret") }, () => ({ blog_post: {} }), () => ({ blog_post: article({ published_at: null }) }), () => ({ blog_post: article({ slug: "different" }) })]) {
    const api = fixture({ fetcher }).load("lib/data/blog.ts")
    await assert.rejects(api.retrieveBlogPost("thoughtful-skin-care"), error => error.message.includes("temporarily unavailable") && !error.message.includes("private"))
  }
})

test("lists fail closed on nonpublished/malformed rows and distinguish a successful empty collection", async () => {
  for (const data of [{ blog_posts: [article({ status: "draft" })], count: 1 }, { blog_posts: [], count: -1 }, { blog_posts: {}, count: 0 }, { blog_posts: [article({ tags: null })], count: 1 }]) {
    const api = fixture({ fetcher: () => data }).load("lib/data/blog.ts")
    await assert.rejects(api.listBlogPosts(), /temporarily unavailable/)
  }
  assert.deepEqual(normal(await fixture({ fetcher: () => ({ blog_posts: [], count: 0 }) }).load("lib/data/blog.ts").listBlogPosts()), { blog_posts: [], count: 0 })
})

test("Next rendering control-flow errors propagate instead of becoming API outages", async () => {
  const error = Object.assign(Error("dynamic render"), { digest: "DYNAMIC_SERVER_USAGE" })
  const api = fixture({ fetcher: () => { throw error } }).load("lib/data/blog.ts")
  await assert.rejects(api.listBlogPosts(), thrown => thrown === error)
  await assert.rejects(api.retrieveBlogPost("thoughtful-skin-care"), thrown => thrown === error)
})

test("sitemap traversal paginates beyond 100 and rejects stalled or duplicated collections", async () => {
  const rows = Array.from({ length: 105 }, (_, i) => article({ id: `blog_${i}`, slug: `story-${i}` }))
  const f = fixture({ fetcher: (_url, { query }) => ({ blog_posts: rows.slice(query.offset, query.offset + query.limit), count: rows.length }) })
  assert.equal((await f.load("lib/data/blog.ts").allPublishedBlogPosts()).length, 105)
  assert.deepEqual(f.calls.map(call => call.options.query.offset), [0, 100])
  const stalled = fixture({ fetcher: () => ({ blog_posts: [], count: 1 }) }).load("lib/data/blog.ts")
  await assert.rejects(stalled.allPublishedBlogPosts(), /temporarily unavailable/)
  const duplicate = fixture({ fetcher: () => ({ blog_posts: [article(), article()], count: 2 }) }).load("lib/data/blog.ts")
  await assert.rejects(duplicate.allPublishedBlogPosts(), /temporarily unavailable/)
})

test("Markdown localizes product/store links, keeps headings semantic, and extracts only linked products", () => {
  const { renderBlogMarkdown } = fixture().load("lib/util/blog-markdown.ts")
  const result = renderBlogMarkdown("# Heading\n\n[One](/products/cleanser) [Two](/us/products/cream?q=1) [Same](https://www.koveatouch.com/us/products/cleanser) [Shop](/store?category=cleansers) [External](https://example.com)", "au")
  assert.ok(result.html.includes('<h2>Heading</h2>'))
  assert.ok(!result.html.includes("<h1>"))
  assert.ok(result.html.includes('href="/au/products/cleanser"'))
  assert.ok(result.html.includes('href="/au/products/cream?q=1"'))
  assert.ok(result.html.includes('href="/au/store?category=cleansers"'))
  assert.ok(result.html.includes('rel="noopener noreferrer"'))
  assert.deepEqual(normal(result.productHandles), ["cleanser", "cream"])
})

for (const value of [
  '<script>alert(1)</script><iframe srcdoc="<script>bad()</script>"></iframe>',
  '<img src=x onerror="alert(1)"><svg onload="alert(1)"></svg>',
  '[x](javascript:alert%281%29)', '[x](jav&#x61;script:alert%281%29)', '[x](data:text/html;base64,PHNjcmlwdD4=)', '[x](vbscript:msgbox%281%29)',
  '[x](//evil.example)', '![<svg onload=alert(1)>](https://tracker.example/a.png)',
]) test(`safe Markdown blocks executable content: ${value.slice(0, 45)}`, () => {
  const { html } = fixture().load("lib/util/blog-markdown.ts").renderBlogMarkdown(value, "in")
  assert.ok(!/<(?:script|iframe|img|svg|object|embed)\b/i.test(html))
  assert.ok(!/<a\b/i.test(html))
})

test("metadata and BlogPosting use country canonicals, editorial SEO, image alt text and safe JSON-LD", () => {
  const f = fixture(), seo = f.load("lib/util/blog-seo.ts"), util = f.load("lib/util/blog.ts")
  const post = article({ title: '</script><script>alert("x")</script>' })
  for (const country of ["us", "au", "in", "de", "dk", "es"]) {
    const metadata = seo.blogArticleMetadata(post, country), structured = seo.blogPosting(post, country)
    assert.equal(metadata.alternates.canonical, `https://www.koveatouch.com/${country}/blog/${post.slug}`)
    assert.equal(metadata.title, post.seo_title)
    assert.equal(metadata.openGraph.type, "article")
    assert.equal(metadata.openGraph.images[0].alt, post.cover_image_alt)
    assert.equal(structured["@type"], "BlogPosting")
    assert.equal(structured.datePublished, post.published_at)
    assert.equal(structured.author.name, post.author)
    assert.equal(structured.mainEntityOfPage["@id"], metadata.alternates.canonical)
    const json = util.safeJsonLd(structured)
    assert.ok(!json.includes("<"))
    assert.deepEqual(JSON.parse(json).headline, post.title)
  }
  assert.deepEqual(normal(seo.blogArticleMetadata(article({ cover_image_url: "javascript:bad()" }), "us").openGraph.images), [])
})

test("listing rendering, pagination, empty states and canonical pages use country paths", async () => {
  const f = fixture({ fetcher: url => url === "/store/regions" ? { regions: [{ id: "region", countries: [{ iso_2: "us" }, { iso_2: "gb" }, { iso_2: "au" }] }] } : ({ blog_posts: [article()], count: 25 }) }), page = f.load(routeRoot + "(index)/page.tsx")
  const props = { params: Promise.resolve({ countryCode: "au" }), searchParams: Promise.resolve({ page: "2" }) }
  const metadata = await page.generateMetadata(props)
  assert.equal(metadata.alternates.canonical, "https://www.koveatouch.com/au/blog?page=2")
  const html = renderToStaticMarkup(await page.default(props))
  assert.ok(html.includes('/au/blog/thoughtful-skin-care'))
  assert.ok(html.includes('/au/blog?page=3'))
  assert.ok(html.includes('dateTime="2026-12-02T00:00:00.000Z"'))
  assert.ok(html.includes("Kovea Editorial"))
  assert.ok(html.includes("Routines"))
  const empty = fixture({ fetcher: () => ({ blog_posts: [], count: 0 }) }).load(routeRoot + "(index)/page.tsx")
  const first = { params: props.params, searchParams: Promise.resolve({}) }
  assert.ok(renderToStaticMarkup(await empty.default(first)).includes("Our journal is taking shape"))
  for (const value of ["0", "-1", "1.5", "oops", ["1", "2"], "999999999999"]) {
    await assert.rejects(page.default({ ...props, searchParams: Promise.resolve({ page: value }) }), /NEXT_NOT_FOUND/)
  }
  await assert.rejects(empty.default(props), /NEXT_NOT_FOUND/)
})

test("article pages show safe content/structured data and unpublished pages use notFound", async () => {
  const f = fixture(), page = f.load(routeRoot + "[slug]/page.tsx")
  const props = { params: Promise.resolve({ countryCode: "in", slug: article().slug }) }
  const html = renderToStaticMarkup(await page.default(props))
  assert.ok(html.includes('type="application/ld+json"'))
  assert.ok(html.includes('href="/in/products/gentle-cleanser"'))
  assert.ok(html.includes("blog-prose"))
  const unpublished = fixture({ fetcher: () => ({ blog_post: article({ status: "archived" }) }) }).load(routeRoot + "[slug]/page.tsx")
  await assert.rejects(unpublished.default(props), /NEXT_NOT_FOUND/)
  await assert.rejects(unpublished.generateMetadata(props), /NEXT_NOT_FOUND/)
})

test("relevant product cards use only editorial links and current-country public products", async () => {
  const f = fixture({ products: [{ id: "p1", title: "Gentle Cleanser", handle: "gentle-cleanser", thumbnail: "https://example.com/p.jpg" }, { id: "p2", title: "Unrelated", handle: "other" }] })
  const related = f.load("modules/blog/components/related-products.tsx").default
  assert.equal(await related({ handles: [], countryCode: "au" }), null)
  const html = renderToStaticMarkup(await related({ handles: ["gentle-cleanser"], countryCode: "au" }))
  assert.ok(html.includes('/au/products/gentle-cleanser'))
  assert.ok(!html.includes("Unrelated"))
  assert.equal(f.productCalls[0].countryCode, "au")
  const unavailable = fixture({ products: Error("offline") }).load("modules/blog/components/related-products.tsx").default
  assert.equal(await unavailable({ handles: ["gentle-cleanser"], countryCode: "au" }), null)
})

test("sitemap adds every published slug only for supported region countries and retains commerce URLs", async () => {
  const f = fixture({ fetcher: (url) => {
    if (url === "/store/regions") return { regions: [{ id: "region", countries: [{ iso_2: "us" }, { iso_2: "au" }, { iso_2: "zz" }] }] }
    if (url === "/store/blog-posts") return { blog_posts: [article()], count: 1 }
    if (url === "/store/product-categories") return { product_categories: [{ handle: "skin/care", is_active: true, is_internal: false }], count: 1 }
    if (url === "/store/products") return { products: [{ handle: "cream", status: "published" }], count: 1 }
    throw Error(`Unexpected API ${url}`)
  } })
  const rows = await f.load("app/sitemap.ts").default(), urls = rows.map(row => row.url)
  for (const country of ["us", "au"]) {
    assert.ok(urls.includes(`https://www.koveatouch.com/${country}/blog`))
    assert.ok(urls.includes(`https://www.koveatouch.com/${country}/blog/${article().slug}`))
    assert.ok(urls.includes(`https://www.koveatouch.com/${country}/products/cream`))
    assert.ok(urls.includes(`https://www.koveatouch.com/${country}/categories/skin/care`))
  }
  assert.ok(!urls.some(url => url.includes("/zz/")))
  assert.equal(rows.find(row => row.url.endsWith(article().slug)).lastModified, article().updated_at)
  const outage = fixture({ fetcher: (url) => {
    if (url === "/store/regions") return { regions: [{ id: "region", countries: [{ iso_2: "us" }] }] }
    if (url === "/store/blog-posts") throw Error("offline")
    if (url === "/store/product-categories") return { product_categories: [], count: 0 }
    if (url === "/store/products") return { products: [{ handle: "cream", status: "published" }], count: 1 }
    throw Error(`Unexpected API ${url}`)
  } })
  await assert.rejects(() => outage.load("app/sitemap.ts").default(), /offline|unavailable/i)
})

test("loading, error, not-found and header/footer/mobile Blog navigation are present", () => {
  const f = fixture()
  assert.ok(renderToStaticMarkup(React.createElement(f.load(routeRoot + "(index)/loading.tsx").default)).includes('role="status"'))
  const html = renderToStaticMarkup(React.createElement(f.load(routeRoot + "error.tsx").default, { error: Error("private diagnostic"), reset() {} }))
  assert.ok(html.includes("Try again"))
  assert.ok(!html.includes("private diagnostic"))
  for (const file of ["modules/layout/templates/nav/index.tsx", "modules/layout/templates/footer/index.tsx"]) assert.ok(fs.readFileSync(path.join(root, file), "utf8").includes('href="/blog"'))
  assert.ok(fs.readFileSync(path.join(root, "modules/layout/components/side-menu/index.tsx"), "utf8").includes('Blog: "/blog"'))
})

test("cover images reject unsafe URLs and replace failed images with an accessible fallback", () => {
  let failed = false
  const f = fixture({ overrides: { react: { ...React, useState: () => [failed, value => { failed = value }] } } })
  const Cover = f.load("modules/blog/components/cover.tsx").default
  const first = Cover({ src: "https://example.com/cover.jpg", alt: "Skincare ritual" })
  first.props.children.props.onError()
  const fallback = renderToStaticMarkup(Cover({ src: "https://example.com/cover.jpg", alt: "Skincare ritual" }))
  assert.ok(!fallback.includes("<img"))
  assert.ok(fallback.includes('role="img" aria-label="Skincare ritual"'))
  const util = f.load("lib/util/blog.ts")
  for (const url of ["javascript:alert(1)", "data:image/svg+xml,test", "https://user:password@example.com/a.jpg", "https://example.com/\\a"]) assert.equal(util.safeBlogImage(url), null)
})
