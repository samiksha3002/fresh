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
function load(file, mocks = {}) {
  const filename = path.join(root, file), module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    fileName: filename,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, { module, exports: module.exports, Headers, URL, console, crypto: { randomUUID: () => "fixture" },
    require: name => Object.hasOwn(mocks, name) ? mocks[name] : createRequire(filename)(name) })
  return module.exports
}
const canonical = load("lib/util/canonical-url.ts")
const guestPages = load("lib/util/guest-pages.ts", { "./canonical-url": canonical })
const contact = load("lib/business-contact.ts")
const ContactDetails = load("modules/support/components/business-contact/index.tsx", { "@lib/business-contact": contact })
const alternates = load("lib/util/regional-alternates.ts", { "./canonical-url": canonical })
function support(country, countries = ["us", "gb", "au"]) {
  return load("modules/support/templates/index.tsx", {
    "@lib/business-contact": contact,
    "@modules/support/components/business-contact": ContactDetails,
    "@modules/support/components/enquiry-form": { default: () => React.createElement("div", { "data-testid": "enquiry-form" }) },
    "@lib/data/regional-indexing": { getRegionalCountries: async () => countries },
    "@lib/util/regional-alternates": alternates,
    "next/navigation": { notFound: () => { throw Error("NEXT_NOT_FOUND") } },
    "@modules/common/components/localized-client-link": { default: ({ href, children, ...props }) => React.createElement("a", { href: `/${country}${href}`, ...props }, children) },
  })
}
for (const country of ["us", "gb", "au"]) {
  test(`${country}: support pages have regional metadata and working localized navigation`, async () => {
    const api = support(country)
    const descriptions = new Set()
    for (const kind of ["contact", "faq", "track-order"]) {
      const metadata = await api.supportMetadata(kind, country)
      assert.equal(metadata.alternates.canonical, `https://www.koveatouch.com/${country}/${kind}`)
      assert.equal(metadata.robots, undefined)
      assert.equal(Object.keys(metadata.alternates.languages).length, 4)
      descriptions.add(metadata.description)
      const html = renderToStaticMarkup(React.createElement(api.default, { kind }))
      for (const route of ["contact", "faq", "track-order"]) assert.ok(html.includes(`href="/${country}/${route}"`))
      assert.ok(html.includes("<h1"))
      assert.ok(!html.includes("<form"), "Form delivery is covered by the business-contact tests")
      if (kind !== "faq") {
        assert.ok(html.includes('href="mailto:koveatouchofficial@gmail.com"'))
        assert.ok(html.includes('href="https://wa.me/919307468847"'))
      } else {
        assert.ok(html.includes(`href="/${country}/shipping-policy"`))
        assert.ok(html.includes(`href="/${country}/refund-policy"`))
        // The answers repeat these facts, so they must match the policy pages.
        for (const [route, fact] of [["shipping-policy", "15-20 days"], ["refund-policy", "within 30 days of delivery"], ["refund-policy", "within three weeks of giving your package to the return shipper"], ["how-to-order", "No payment details are collected at checkout."]]) {
          assert.ok(html.includes(fact))
          assert.ok(fs.readFileSync(path.join(root, `app/[countryCode]/(main)/${route}/page.tsx`), "utf8").includes(fact))
        }
      }
      const route = load(`app/[countryCode]/(main)/${kind}/page.tsx`, { "@modules/support/templates": { ...api, default: api.default } })
      assert.equal((await route.generateMetadata({ params: Promise.resolve({ countryCode: country }) })).alternates.canonical, metadata.alternates.canonical)
      assert.equal(route.default().props.kind, kind)
    }
    assert.equal(descriptions.size, 3)
  })
}
test("support metadata does not invent unavailable regional equivalents", async () => {
  await assert.rejects(support("gb", ["us", "au"]).supportMetadata("contact", "gb"), /NEXT_NOT_FOUND/)
  const metadata = await support("us", ["us", "au"]).supportMetadata("faq", "us")
  assert.equal(metadata.alternates.languages["en-GB"], undefined)
})
test("unprefixed support navigation gets the requested region; existing regional support URLs do not redirect", async () => {
  class Response {
    constructor() { this.status = 200; this.cookies = { set() {} } }
    static next() { return new Response() }
    static redirect(url, status) { return { status, location: String(url) } }
  }
  const { middleware } = load("middleware.ts", { "@lib/util/catalog-read": load("lib/util/catalog-read.ts"), "@lib/util/guest-pages": guestPages, "next/server": { NextResponse: Response } })
  for (const country of ["us", "gb", "au"]) for (const route of ["contact", "faq", "track-order"]) {
    const request = pathname => ({ nextUrl: { pathname, clone: () => new URL(`https://www.koveatouch.com${pathname}?keep=1`) }, headers: { get: () => country.toUpperCase() }, cookies: { get: () => "fixture" } })
    const result = await middleware(request(`/${route}`))
    assert.equal(result.status, 307)
    assert.equal(result.location, `https://www.koveatouch.com/${country}/${route}?keep=1`)
    assert.equal((await middleware(request(`/${country}/${route}`))).status, 200)
  }
})

test("replaced product redirects are permanent, regional and query-preserving before any catalog read", async () => {
  const { middleware } = load("middleware.ts", {
    "@lib/util/catalog-read": load("lib/util/catalog-read.ts"),
    "@lib/util/guest-pages": guestPages,
    "next/server": { NextResponse: { redirect: (url, status) => ({ status, location: String(url) }) } },
  })
  for (const [from, to] of [
    ["benzac-ac-5-gel", "benzoyl-peroxide-acne-treatment-benzac-ac-5-gel"],
    ["cosrx-salicylic-acid-daily-gentle-cleanser", "salicylic-acid-cleanser-cosrx"],
    ["panoxyl-4-benzoyl-peroxide-acne-creamy-wash-gentle-ph-balanced", "panoxyl-acne-creamy-wash-6-oz-30316022706"],
  ]) for (const country of ["us", "gb", "au"]) {
    const input = new URL(`https://www.koveatouch.com/${country}/products/${from}?v_id=variant&utm_source=bing&tag=one&tag=two`)
    const result = await middleware({ nextUrl: { pathname: input.pathname, clone: () => new URL(input) } })
    assert.equal(result.status, 308)
    const destination = new URL(result.location)
    assert.equal(destination.pathname, `/${country}/products/${to}`)
    assert.equal(destination.search, input.search)
  }
})
