// Standalone production-build check. Supply a loopback BASE_URL, an installed
// PLAYWRIGHT_MODULE, and CHECKOUT_FIXTURE_CARTS (US/GB/AU memory-only cart IDs).
// The fixture carts must contain the long contact/address values being tested.
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright")
const origin = process.env.BASE_URL || "http://127.0.0.1:8180"
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(origin).hostname), "Use an isolated loopback storefront")
const carts = JSON.parse(process.env.CHECKOUT_FIXTURE_CARTS || "{}")
for (const country of ["us", "gb", "au"]) assert.ok(carts[country]?.startsWith("cart_memory_"), "Supply synthetic memory-only checkout carts")
const directory = process.env.BROWSER_ARTIFACT_DIR
if (directory) fs.mkdirSync(directory, { recursive: true })
const report = { checks: [], status: "RUNNING" }
const names = { us: "United States", gb: "United Kingdom", au: "Australia" }
const live = "https://www.koveatouch.com"
function record(check, details) {
  report.checks.push({ check, ...details, status: "PASS" })
  if (directory) fs.writeFileSync(path.join(directory, "three-findings-browser-report.json"), JSON.stringify(report, null, 2))
  if (report.checks.length % 12 === 0) console.log("PASS browser checks", report.checks.length)
}
async function ready(page, selector) {
  await page.waitForFunction(selector => {
    const node = document.querySelector(selector)
    return node && Object.keys(node).some(key => key.startsWith("__reactProps") && typeof node[key].onClick === "function")
  }, selector)
}
async function metadata(page) {
  const url = new URL(page.url()), query = new URLSearchParams(url.search)
  query.delete("sortBy")
  if (query.get("page") === "1") query.delete("page")
  query.sort()
  const expected = live + url.pathname + (query.size ? "?" + query : "")
  await page.waitForFunction(expected => [...document.querySelectorAll('link[rel="canonical"]')].some(node => node.href === expected), expected)
  // Allow the navigation commit to paint before checking for leftover links.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  assert.deepEqual(await page.locator('link[rel="canonical"]').evaluateAll(nodes => nodes.map(node => node.href)), [expected], "Canonical must be unique and current: " + page.url())
  const languages = await page.locator("link[hreflang]").evaluateAll(nodes => nodes.map(node => ({ language: node.hreflang, href: node.href })))
  assert.equal(languages.length, 4, "No stale hreflang links: " + page.url())
  for (const [country, language] of [["us", "en-US"], ["gb", "en-GB"], ["au", "en-AU"], ["us", "x-default"]]) {
    assert.ok(languages.some(link => link.language === language && link.href === expected.replace(/\/(us|gb|au)(?=\/|\?|$)/, "/" + country)))
  }
  if (url.pathname.endsWith("/store") && (query.has("category") || query.has("concern"))) {
    assert.ok((await page.locator('meta[name="robots"]').last().getAttribute("content")).includes("noindex, follow"))
  } else {
    assert.equal(await page.locator('meta[name="robots"][content*="noindex"]').count(), 0, "No stale exclusion on an indexable route")
  }
}
async function country(page, target, viewport) {
  await page.evaluate(() => window.scrollTo(0, 0))
  if (viewport === "desktop") {
    await ready(page, 'button[aria-label="Select country"]')
    await page.getByRole("button", { name: "Select country", exact: true }).click()
    await page.getByRole("button", { name: new RegExp("^" + names[target]) }).click()
  } else {
    await ready(page, '[data-testid="nav-menu-button"]')
    await page.getByTestId("nav-menu-button").tap()
    await page.getByRole("button", { name: /Shipping to:/ }).tap()
    await page.getByRole("option", { name: new RegExp(names[target]) }).tap()
  }
  await page.waitForURL(url => url.pathname.startsWith("/" + target + "/"), { waitUntil: "domcontentloaded" })
  if (viewport === "mobile" && await page.getByTestId("close-menu-button").isVisible()) await page.getByTestId("close-menu-button").tap()
}
async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome", headless: true })
  let page
  try {
    for (const [viewport, size] of [["desktop", { width: 1440, height: 1000 }], ["mobile", { width: 390, height: 844 }]]) {
      const context = await browser.newContext({ viewport: size, ...(viewport === "mobile" ? { isMobile: true, hasTouch: true } : {}) })
      await context.addInitScript(() => { localStorage.setItem("fresh-analytics-consent-v1", "rejected"); sessionStorage.setItem("kt-welcome-popup-dismissed", "true") })
      await context.route("**/*", route => ["GET", "HEAD", "OPTIONS"].includes(route.request().method()) || new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
      page = await context.newPage()
      page.setDefaultTimeout(30000)
      for (const query of ["category=sunscreens&concern=aging", "category=all-skincare&concern=aging&sortBy=price_desc&page=2"]) {
        await page.goto(origin + "/us/store?" + query, { waitUntil: "domcontentloaded" })
        for (const target of ["gb", "au", "us", "au", "gb", "us"]) {
          await country(page, target, viewport)
          assert.equal(new URL(page.url()).pathname, "/" + target + "/store")
          assert.equal(new URL(page.url()).search, "?" + query)
          await page.getByTestId("products-list").waitFor()
          const handles = await page.locator('[data-testid="products-list"] a[href*="/products/"]').evaluateAll(nodes => nodes.map(node => new URL(node.href).pathname.split("/products/")[1]))
          if (query.includes("sunscreens")) assert.deepEqual(handles, ["l-oreal-paris-glycolic-acid-glowing-and-protecting-csms-cleanser-serum-moisturizer-sunscreen-regime-kit"])
          else assert.equal(handles.length, 12)
          await metadata(page)
          record("Filtered country switch with unique metadata", { viewport, country: target, query })
        }
      }
      for (const market of ["us", "gb", "au"]) {
        await page.goto(origin + "/" + market + "/store", { waitUntil: "domcontentloaded" })
        for (let cycle = 0; cycle < 2; cycle++) {
          for (const route of ["contact", "faq", "track-order", "blog", "categories/acne", "store?category=sunscreens"]) {
            await page.locator(`footer a[href="/${market}/${route}"]`).click()
            const destination = route
            await page.waitForURL(origin + "/" + market + "/" + destination, { waitUntil: "domcontentloaded" })
            await page.getByRole("heading", { level: 1 }).waitFor()
            await metadata(page)
            record("Client navigation replaces metadata", { viewport, country: market, route, cycle })
          }
          await page.locator('[data-testid="products-list"] a[href*="/products/"]').first().click()
          await page.waitForURL(url => url.pathname.startsWith("/" + market + "/products/"), { waitUntil: "domcontentloaded" })
          await metadata(page)
          record("Product client navigation replaces metadata", { viewport, country: market, cycle })
          await page.goBack({ waitUntil: "domcontentloaded" }); await metadata(page)
          await page.goBack({ waitUntil: "domcontentloaded" }); await metadata(page)
          await page.goForward({ waitUntil: "domcontentloaded" }); await metadata(page)
          record("History navigation replaces metadata", { viewport, country: market, cycle })
        }
      }
      for (const width of viewport === "mobile" ? [320, 390, 768] : [1440]) {
        await page.setViewportSize({ width, height: 1000 })
        for (const market of ["us", "gb", "au"]) {
          await context.addCookies([{ name: "_medusa_cart_id", value: carts[market], url: origin }])
          await page.goto(origin + "/" + market + "/checkout?step=delivery", { waitUntil: "domcontentloaded" })
          await page.getByTestId("checkout-address-summary").waitFor()
          const layout = await page.evaluate(() => {
            const parent = document.querySelector('[data-testid="checkout-address-summary"]')
            const email = parent.querySelector('[data-testid="shipping-contact-summary"] p:last-child')
            const billing = parent.querySelector('[data-testid="billing-address-summary"]')
            const textRects = node => { const range = document.createRange(); range.selectNodeContents(node); return [...range.getClientRects()] }
            const overlap = textRects(email).some(a => textRects(billing).some(b => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top))
            return { overlap, fits: parent.scrollWidth <= parent.clientWidth + 1, email: email.textContent }
          })
          assert.equal(layout.overlap, false, "Contact text overlaps billing at width " + width)
          assert.equal(layout.fits, true, "Summary overflows at width " + width)
          assert.ok(layout.email.length > 50, "Use a long-email fixture to test wrapping")
          if (directory) await page.getByTestId("checkout-address-summary").screenshot({ path: path.join(directory, `summary-${market}-${width}.png`) })
          record("Checkout summary wraps without overlap", { viewport, country: market, width })
        }
      }
      await context.close()
    }
    report.status = "PASS"
  } catch (error) {
    report.status = "FAIL"; report.error = error.message; report.url = page?.url()
    if (directory && page) await page.screenshot({ path: path.join(directory, "regression-failure.png"), fullPage: true }).catch(() => {})
    throw error
  } finally {
    if (directory) fs.writeFileSync(path.join(directory, "three-findings-browser-report.json"), JSON.stringify(report, null, 2))
    await browser.close()
  }
}
main().then(() => console.log("PASS", report.checks.length, "three-finding browser checks")).catch(error => { console.error(error); process.exitCode = 1 })
