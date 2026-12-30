const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm"), { createRequire } = require("node:module")
const ts = require("typescript"), React = require("react"), { renderToStaticMarkup } = require("react-dom/server")
const root = path.resolve(__dirname, "../src"), backend = path.resolve(__dirname, "../../backend/src")
function load(filename, mocks = {}, globals = {}) {
  const module = { exports: {} }
  const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), { fileName: filename, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } })
  vm.runInNewContext(output.outputText, { module, exports: module.exports, process: { env: {} }, Buffer, URL, AbortSignal, ...globals, require: name => Object.hasOwn(mocks, name) ? (mocks[name]?.default && !mocks[name].__esModule ? { __esModule: true, ...mocks[name] } : mocks[name]) : createRequire(filename)(name) })
  return module.exports
}
const contact = load(path.join(root, "lib/business-contact.ts"))
test("official contact, social links and schema render consistently for US/GB/AU", async () => {
  const BusinessContact = load(path.join(root, "modules/support/components/business-contact/index.tsx"), { "@lib/business-contact": contact })
  const canonical = load(path.join(root, "lib/util/canonical-url.ts"))
  const schema = load(path.join(root, "lib/util/structured-data.ts"), { "../business-contact": contact, "./canonical-url": canonical })
  for (const countryCode of ["us", "gb", "au"]) {
    const Footer = load(path.join(root, "modules/layout/templates/footer/index.tsx"), {
      "@modules/support/components/business-contact": BusinessContact,
      "@lib/business-contact": contact,
      "@modules/support/components/enquiry-form": { default: () => React.createElement("div", null, "Enquiry fixture") },
      "next/image": { default: props => React.createElement("img", { src: props.src, alt: props.alt }) },
      "@modules/common/components/localized-client-link": { default: ({ href, children, ...props }) => React.createElement("a", { href: `/${countryCode}${href}`, ...props }, children) },
    }).default
    const html = renderToStaticMarkup(await Footer({ countryCode }))
    assert(html.includes('href="mailto:koveatouchofficial@gmail.com"'))
    assert(html.includes('href="tel:+919307468847"'))
    assert(html.includes("Madhavbhag Building")); assert(html.includes(contact.businessContact.instagram)); assert(html.includes(contact.businessContact.facebook))
    assert(html.includes("<svg")); assert(html.includes('rel="noopener noreferrer"'))
  }
  assert.equal(schema.organization.contactPoint[0].email, contact.businessContact.email)
  assert.equal(schema.organization.address.postalCode, "440024")
  const returns = schema.organization.hasMerchantReturnPolicy
  assert.ok(fs.readFileSync(path.join(root, "app/[countryCode]/(main)/refund-policy/page.tsx"), "utf8").includes(`within ${returns.merchantReturnDays} days of delivery for a full refund`))
  assert.equal(schema.website.name, "Kovea Touch")
  assert.equal(schema.website.url, "https://www.koveatouch.com/")
  assert.equal(schema.website.publisher["@id"], schema.organization["@id"])
  for (const link of schema.organization.sameAs) assert.equal(new URL(link).search, "")
})
test("enquiry forms POST private fields in JSON and report only confirmed delivery", async () => {
  const states = [], form = { reset() { this.didReset = true } }
  const ReactMock = { ...React, useState: initial => [initial, x => states.push(x)] }
  let sent
  const Form = load(path.join(root, "modules/support/components/enquiry-form/index.tsx"), { react: ReactMock }, {
    FormData: class { *[Symbol.iterator]() { yield ["email", "customer@example.test"]; yield ["name", "Customer"]; yield ["message", "Private order question"]; } },
    fetch: async (url, init) => { sent = { url, init }; return { ok: true, json: async () => ({ message: "Your enquiry has been delivered to Kovea Touch." }) } },
  }).default
  const tree = Form({ variant: "consultation" })
  assert.equal(tree.props.method, "post")
  await tree.props.onSubmit({ preventDefault() {}, currentTarget: form })
  assert.equal(sent.url, "/api/business-enquiries"); assert.equal(sent.init.method, "POST")
  assert.equal(JSON.parse(sent.init.body).email, "customer@example.test"); assert.equal(JSON.parse(sent.init.body).kind, "consultation")
  assert.equal(form.didReset, true); assert(states.includes("Your enquiry has been delivered to Kovea Touch."))
})
test("backend validates input, fixed recipient and delivery failures without exposing provider errors", async () => {
  let submitted
  const notification = load(path.join(backend, "lib/business-contact.ts"))
  const message = notification.businessNotification("business-enquiry", "New enquiry", [["Email", "customer@example.test"], ["Phone", ""], ["Message", "<script>x</script>\nline"]])
  assert(!message.content.html.includes("<script>")); assert(message.content.html.includes("<br>line")); assert(!message.content.text.includes("Phone"))
  assert.equal(message.to, "koveatouchofficial@gmail.com"); assert.equal(message.from, undefined)
  const route = load(path.join(backend, "api/store/business-enquiries/route.ts"), { "@medusajs/framework/zod": { z: createRequire(path.join(backend, "../package.json"))("zod").z }, "../../../workflows/send-business-enquiry": { sendBusinessEnquiryWorkflow: () => ({ run: async ({ input }) => { submitted = input; if (input.message === "trigger failure") throw Error("SECRET_PROVIDER_ERROR") } }) } })
  const res = () => ({ setHeader() {}, status(n) { this.code = n; return this }, json(data) { this.data = data; return this } })
  const valid = { name: "Customer", email: "customer@example.test", message: "Private order question", kind: "support" }
  let r = res(); await route.POST({ body: valid, scope: {} }, r); assert.equal(r.code, 201); assert.equal(submitted.email, valid.email)
  for (const body of [{ ...valid, website: "bot" }, { ...valid, email: "bad" }, { ...valid, message: "x" }, { ...valid, to: "attacker@example.test" }]) {
    r = res(); await route.POST({ body, scope: {} }, r); assert.equal(r.code, 400)
  }
  r = res(); await route.POST({ body: { ...valid, message: "trigger failure" }, scope: {} }, r); assert.equal(r.code, 503); assert(!JSON.stringify(r.data).includes("SECRET"))
})
test("same-origin proxy rejects cross-site submissions and never puts private data into URLs", async () => {
  let sent
  const route = load(path.join(root, "app/api/business-enquiries/route.ts"), { "next/server": { NextResponse: { json: (data, init) => ({ data, ...init }) } } }, {
    process: { env: { MEDUSA_BACKEND_URL: "https://backend.example.test", NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY: "pk_fixture" } },
    fetch: async (url, init) => { sent = { url, init }; return { ok: true } },
  })
  const make = origin => {
    const request = new Request("https://shop.example.test/api/business-enquiries", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ email: "private@example.test" }) })
    request.nextUrl = new URL(request.url); return request
  }
  assert.equal((await route.POST(make("https://evil.example.test"))).status, 403)
  assert.equal(sent, undefined)
  assert.equal((await route.POST(make("https://shop.example.test"))).status, 201)
  assert.equal(sent.url, "https://backend.example.test/store/business-enquiries"); assert(sent.init.body.includes("private@example.test"))
})
test("business notifications use the fixed inbox and a failed order email never affects the order", async () => {
  const steps = {}, sent = [], errors = []
  const helpers = load(path.join(backend, "lib/business-contact.ts"))
  const utils = { Modules: { NOTIFICATION: "notification" }, ContainerRegistrationKeys: { QUERY: "query", LOGGER: "logger" } }
  const sdk = { createStep: (name, fn) => { steps[name] = fn; return () => ({}) }, createWorkflow: () => ({}), StepResponse: class { constructor(result) { this.result = result } }, WorkflowResponse: class {} }
  const mocks = { "@medusajs/framework/utils": utils, "@medusajs/framework/workflows-sdk": sdk, "../lib/business-contact": helpers }
  load(path.join(backend, "workflows/send-business-enquiry.ts"), mocks)
  load(path.join(backend, "workflows/send-business-order-notification.ts"), mocks)
  const services = {
    notification: { createNotifications: async input => { sent.push(input) } },
    query: { graph: async () => ({ data: [{ id: "order_fixture", display_id: 7, email: "customer@example.test", currency_code: "gbp", total: 12.5, items: [{ title: "Serum", quantity: 2 }] }] }) },
    logger: { error: message => errors.push(message) },
  }
  const container = { resolve: name => services[name] }
  await steps["send-business-enquiry"]({ name: "Customer", email: "customer@example.test", message: "Please refund", kind: "return" }, { container })
  await steps["send-business-order-notification"]({ id: "order_fixture" }, { container })
  for (const message of sent) { assert.equal(message.to, helpers.BUSINESS_EMAIL); assert.equal(message.from, undefined) }
  assert.equal(sent[0].content.subject, "New return or refund request")
  assert.equal(sent[0].provider_data.reply_to, "customer@example.test")
  assert.equal(sent[1].idempotency_key, "business-order:order_fixture")
  assert(sent[1].content.text.includes("2 x Serum")); assert(sent[1].content.text.includes("12.50 GBP"))
  const subscriber = load(path.join(backend, "subscribers/business-order-notification.ts"), { "@medusajs/framework/utils": utils, "../workflows/send-business-order-notification": { sendBusinessOrderNotificationWorkflow: () => ({ run: async () => { throw Error("SECRET_PROVIDER_ERROR") } }) } })
  await subscriber.default({ event: { data: { id: "order_fixture" } }, container })
  assert.equal(errors.length, 1); assert(!errors[0].includes("SECRET"))
})
test("rate limit is per submitted address, not the shared storefront IP", () => {
  const { businessEnquiryLimit } = load(path.join(backend, "api/business-enquiry-limit.ts"))
  const send = email => { let code = 200; businessEnquiryLimit({ ip: "10.0.0.1", body: { email } }, { setHeader() {}, status(n) { code = n; return this }, json() {} }, () => {}); return code }
  for (let i = 0; i < 5; i++) assert.equal(send("a@example.test"), 200)
  assert.equal(send("A@example.test "), 429); assert.equal(send("b@example.test"), 200)
})
