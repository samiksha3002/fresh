// Tests only a loopback production server with synthetic carts and a mock backend.
// Set PLAYWRIGHT_MODULE to an existing Playwright installation.
const assert = require("node:assert/strict"), http = require("node:http"), path = require("node:path"), fs = require("node:fs")
const { spawn } = require("node:child_process")
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright")
const app = path.resolve(__dirname, ".."), output = process.env.CHECKOUT_BROWSER_OUTPUT
if (output) fs.mkdirSync(output, { recursive: true })
const report = [], requests = [], carts = new Map()
const countries = { us: ["usd", "US"], gb: ["gbp", "UK"], au: ["aud", "Australia"] }
const regions = Object.entries(countries).map(([code, [currency_code, name]]) => ({ id: "reg_" + code, name, currency_code, countries: [{ iso_2: code, display_name: name }] }))
let failQuote = false, failComplete = false, completions = 0, processOutput = "", child, browser
const receiptToken = "ebbe0900-1111-4111-8111-111111111111"
function makeCart(country) {
  const region = regions.find(entry => entry.id === "reg_" + country)
  return { id: "cart_fixture_" + country, currency_code: region.currency_code, region_id: region.id, region, sales_channel_id: "sc_fixture", customer_id: null, email: "", metadata: {}, promotions: [], shipping_methods: [], items: [{
    id: "item_fixture", product_id: "prod_fixture", variant_id: "variant_fixture", title: "Synthetic skincare", product_title: "Synthetic skincare", variant_title: "50ml",
    quantity: 2, unit_price: 20, total: 40, subtotal: 40, tax_total: 0, variant: { id: "variant_fixture", title: "50ml", options: [{ value: "50ml" }] },
    thumbnail: null,
  }], item_subtotal: 40, subtotal: 40, shipping_subtotal: 0, tax_total: 0, discount_subtotal: 0, total: 40 }
}
for (const country of Object.keys(countries)) { const cart = makeCart(country); carts.set(cart.id, cart) }
let currentPage
let received
const mock = http.createServer(async (req, res) => {
  let body = ""
  for await (const chunk of req) body += chunk
  const url = new URL(req.url, "http://localhost")
  requests.push({ path: req.url, method: req.method, auth: req.headers.authorization, body: body ? JSON.parse(body) : null })
  const payload = body ? JSON.parse(body) : {}
  res.setHeader("Content-Type", "application/json")
  const send = (data, status = 200) => { res.statusCode = status; res.end(JSON.stringify(data)) }
  if (url.pathname === "/store/checkout-config") return send({ mode: "pay_later", provider_id: "pp_kovea-pay-later_manual", countries: Object.keys(countries) })
  if (url.pathname === "/store/regions") return send({ regions })
  if (url.pathname === "/store/customers/me") return req.headers.authorization ? send({ customer: { id: "cus_fixture", email: "member@example.test", first_name: "Member", last_name: "Customer", phone: "+14155552671", addresses: [] } }) : send({}, 401)
  if (/^\/store\/carts\/cart_fixture_/.test(url.pathname)) return send({ cart: carts.get(url.pathname.split("/")[3]) })
  if (url.pathname === "/store/pay-later/quote") {
    if (failQuote) return send({ message: "Synthetic delivery outage. Please retry." }, 503)
    const cart = carts.get(payload.cart_id)
    assert.ok(cart, "Proxy must use cookie cart")
    const { full_name, ...address } = payload.address
    cart.shipping_address = { ...address, first_name: full_name, last_name: "" }
    cart.email = payload.address.email
    cart.metadata.customer_notes = payload.notes
    const amount = payload.shipping_option_id === "so_express" ? 10 : 5
    cart.shipping_methods = [{ id: "sm_fixture", shipping_option_id: amount === 10 ? "so_express" : "so_standard", name: amount === 10 ? "Express" : "Standard", amount }]
    cart.shipping_subtotal = amount; cart.total = 40 + amount
    return send({ cart, quote_id: "fbbf0900-2222-4222-8222-222222222222", options: [{ id: "so_standard", name: "Standard", amount: 5 }, { id: "so_express", name: "Express", amount: 10 }] })
  }
  if (url.pathname === "/store/pay-later/complete") {
    completions++
    if (failComplete) return send({ message: "Synthetic timeout. Retry Place Order to recover." }, 503)
    const cart = carts.get(payload.cart_id)
    received = { ...cart, id: "order_fixture", display_id: 1234, created_at: new Date().toISOString(), status: "pending", payment_collections: [{ status: "awaiting" }], shipping_total: cart.shipping_subtotal }
    // The real receipt endpoint only returns shipping_total.
    delete received.shipping_subtotal
    await new Promise(resolve => setTimeout(resolve, 500))
    return send({ receipt_token: receiptToken }, 201)
  }
  if (url.pathname === "/store/pay-later/receipt") return payload.receipt_token === receiptToken && received ? send({ order: received }) : send({}, 404)
  return send({ message: "Unmocked fixture request: " + url.pathname }, 404)
})
const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", resolve))
async function fill(page, country) {
  await page.getByLabel("Full name", { exact: true }).fill("Synthetic Customer")
  await page.getByLabel("Email address", { exact: true }).fill("customer@example.test")
  await page.getByLabel("Phone / WhatsApp (with international country code)", { exact: true }).fill("+14155552671")
  await page.getByLabel("Address line 1", { exact: true }).fill("1 Test Way")
  await page.getByLabel("Address line 2 (optional)", { exact: true }).fill("Suite Test")
  await page.getByLabel("City", { exact: true }).fill("Synthetic City")
  if (country === "gb") await page.getByLabel("State / province", { exact: true }).fill("London")
  else await page.getByLabel("State / province", { exact: true }).selectOption(country === "us" ? "CA" : "NSW")
  await page.getByLabel("ZIP / postal code", { exact: true }).fill(country === "us" ? "90210" : country === "au" ? "2000" : "SW1A 1AA")
}
async function main() {
  await listen(mock)
  const backend = "http://127.0.0.1:" + mock.address().port
  const portServer = http.createServer(); await listen(portServer); const port = portServer.address().port; await new Promise(resolve => portServer.close(resolve))
  const origin = "http://127.0.0.1:" + port
  const env = { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", MEDUSA_BACKEND_URL: backend, NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY: "pk_fixture_only", NEXT_PUBLIC_BASE_URL: origin }
  child = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: app, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
  child.stdout.on("data", chunk => processOutput += chunk); child.stderr.on("data", chunk => processOutput += chunk)
  await new Promise((resolve, reject) => {
    const until = Date.now() + 60000
    const check = async () => { try { await fetch(origin + "/api/checkout/quote", { signal: AbortSignal.timeout(2000) }); resolve() } catch { if (Date.now() > until) reject(Error(processOutput)); else setTimeout(check, 250) } }
    check()
  })
  browser = await chromium.launch({ headless: true, channel: "chrome" })
  for (const country of ["us", "gb", "au"]) {
    for (const mobile of [false, true]) {
      const context = await browser.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1100 } })
      await context.addCookies([{ name: "_medusa_cart_id", value: "cart_fixture_" + country, url: origin }])
      const page = await context.newPage(); currentPage = page
      await page.goto(origin + "/" + country + "/checkout")
      await page.getByRole("heading", { name: "A thoughtful start to your routine" }).waitFor()
      const rejectAnalytics = page.getByRole("button", { name: "Reject analytics", exact: true })
      // The banner appears just after load and covers Place Order on mobile.
      await rejectAnalytics.waitFor({ timeout: 10000 }); await rejectAnalytics.click()
      assert.equal(await page.locator('iframe[src*="stripe"],iframe[src*="paypal"],input[autocomplete="cc-number"]').count(), 0)
      assert.equal(await page.getByRole("button", { name: /^(Next|Continue)$/ }).count(), 0)
      await fill(page, country)
      await page.getByRole("button", { name: "Place Order", exact: true }).waitFor({ state: "visible" })
      await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button => button.textContent === "Place Order" && !button.disabled))
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
      assert.equal(overflow, false, "Checkout must fit its viewport")
      if (mobile) { assert.equal(await page.locator("details").isVisible(), true); await page.locator("summary").click() }
      else {
        const form = await page.locator("fieldset").boundingBox(), aside = await page.locator("aside").boundingBox()
        assert.ok(aside.x >= form.x + form.width || form.x >= aside.x + aside.width, "Desktop columns must sit side by side")
        assert.equal(await page.locator("aside").evaluate(node => getComputedStyle(node).position), "sticky")
      }
      await page.getByLabel("Express", { exact: false }).check()
      await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button => button.textContent === "Place Order" && !button.disabled))
      assert.ok(requests.some(request => request.body?.shipping_option_id === "so_express"))
      if (output) await page.screenshot({ path: path.join(output, country + (mobile ? "-mobile" : "-desktop") + ".png"), fullPage: true })
      report.push({ country, layout: mobile ? "mobile" : "desktop", status: "PASS" })
      if (country === "us" && mobile) {
        failQuote = true
        await page.getByLabel("City", { exact: true }).fill("Preserved city")
        await page.locator('form[aria-label="Single page checkout"] [role=alert]').first().waitFor()
        assert.equal(await page.getByLabel("City", { exact: true }).inputValue(), "Preserved city")
        failQuote = false
        await page.getByRole("button", { name: "Refresh delivery and totals" }).click()
        await page.waitForFunction(() => [...document.querySelectorAll("button")].some(button => button.textContent === "Place Order" && !button.disabled))
        failComplete = true
        await page.getByRole("button", { name: "Place Order", exact: true }).click()
        await page.locator('form[aria-label="Single page checkout"] [role=alert]').first().waitFor()
        assert.equal(await page.getByLabel("Email address", { exact: true }).inputValue(), "customer@example.test")
        failComplete = false
        const before = completions
        await page.getByRole("button", { name: "Place Order", exact: true }).dblclick()
        await page.waitForURL("**/checkout/received")
        await page.getByRole("heading", { name: "Thank you! Your order has been received." }).waitFor()
        assert.equal(await page.getByTestId("cart-shipping").getAttribute("data-value"), "10", "Receipt must show the shipping charged")
        assert.equal(completions, before + 1, "Double click must complete only once")
        const cookies = await context.cookies()
        assert.ok(!cookies.some(cookie => cookie.name === "_medusa_cart_id" && cookie.value))
        assert.ok(cookies.find(cookie => cookie.name === "_kovea_receipt")?.httpOnly)
        assert.ok(!page.url().includes("customer") && !page.url().includes("order_fixture"))
        report.push({ recovery: "quote and order errors preserve fields; double click safe; private receipt; cart cleared after success", status: "PASS" })
      }
      await context.close()
    }
  }
  const memberContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await memberContext.addCookies([{ name: "_medusa_cart_id", value: "cart_fixture_gb", url: origin }, { name: "_medusa_jwt", value: "fixture-member-token", url: origin }])
  const member = await memberContext.newPage()
  await member.goto(origin + "/gb/checkout")
  await member.getByRole("heading", { name: "A thoughtful start to your routine" }).waitFor()
  assert.ok(requests.some(request => request.path.startsWith("/store/customers/me") && request.auth === "Bearer fixture-member-token"))
  assert.ok(requests.every(request => !request.path.includes("customer@example") && !request.path.includes("Synthetic%20Customer")))
  const crossSite = await memberContext.request.post(origin + "/api/checkout/complete", { headers: { origin: "https://other.example.test" }, data: { quote_id: "fixture" } })
  assert.equal(crossSite.status(), 403)
  report.push({ authenticated: "customer session forwarded; cross-site completion rejected; no personal details in URLs", status: "PASS" })
  await memberContext.close()
  if (output) fs.writeFileSync(path.join(output, "browser-report.json"), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ status: "PASS", checks: report }))
}
main().catch(async error => {
  console.error(error)
  if (currentPage) {
    console.error((await currentPage.locator("body").innerText()).slice(-3500))
    if (output) await currentPage.screenshot({ path: path.join(output, "failure.png"), fullPage: true })
  }
  console.error("Fixture API paths:", requests.slice(-10).map(request => request.path))
  console.error(processOutput.slice(-4000)); process.exitCode = 1
})
.finally(async () => { if (browser) await browser.close(); if (child) child.kill(); mock.close() })
