const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
function fixture(fetcher, env = {}) {
  const module = { exports: {} }
  const source = fs.readFileSync(
    path.join(__dirname, "../src/lib/util/indexnow.ts"),
    "utf8"
  )
  vm.runInNewContext(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText,
    {
      module,
      exports: module.exports,
      URL,
      Request,
      Response,
      TextDecoder,
      Uint8Array,
      AbortSignal,
      process: { env },
      fetch: fetcher,
      require: (name) =>
        name === "node:crypto"
          ? require(name)
          : name === "./canonical-url"
          ? { CANONICAL_ORIGIN: "https://www.koveatouch.com" }
          : {},
    }
  )
  const helpers = module.exports
  const route = { exports: {} }
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(
        path.join(__dirname, "../src/app/api/indexnow/route.ts"),
        "utf8"
      ),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } }
    ).outputText,
    {
      module: route,
      exports: route.exports,
      Response,
      process: { env },
      require: () => helpers,
    }
  )
  return { ...helpers, POST: route.exports.POST }
}
const origin = "https://www.koveatouch.com",
  change = { url: origin + "/us/products/cleanser", action: "updated" }
const secret = "test-secret-separate-from-public-key-12345"
const request = (body) =>
  new Request("http://localhost/api/indexnow", {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  })
test("only explicit approval and canonical public routes qualify; no private, query, foreign or conflicting URLs", () => {
  const f = fixture()
  assert.equal(f.approvedChanges({ changes: [change] }), null)
  for (const url of [
    "https://evil.example/us",
    origin + "/us/cart",
    origin + "/us/account",
    origin + "/us/order/order_abc",
    origin + "/us/store?category=acne",
    origin + "/us/blog/post#x",
    origin + "/us/products/%2e%2e",
    origin + "/de/store",
    origin + "/us/",
  ])
    assert.equal(
      f.approvedChanges({ approved: true, changes: [{ ...change, url }] }),
      null,
      url
    )
  const approved = f.approvedChanges({
    approved: true,
    changes: [change, change],
  })
  assert.equal(approved.length, 1)
  assert.equal(
    f.approvedChanges({
      approved: true,
      changes: [change, { ...change, action: "deleted" }],
    }),
    null
  )
  assert.equal(
    f.approvedChanges({ approved: true, changes: Array(101).fill(change) }),
    null
  )
})
test("submission authorization is separate from public proof and disabled by default", async () => {
  const f = fixture(
    () => {
      throw Error("No network expected")
    },
    { INDEXNOW_SUBMISSION_SECRET: secret }
  )
  assert.equal(f.authorizedIndexNow(`Bearer ${f.INDEXNOW_KEY}`), false)
  assert.equal(f.authorizedIndexNow(`Bearer ${secret}`), true)
  assert.equal(
    (await f.POST(request({ approved: true, changes: [change] }))).status,
    503
  )
  const unauthorized = new Request("http://localhost/api/indexnow", {
    method: "POST",
  })
  assert.equal((await f.POST(unauthorized)).status, 401)
})
test("ownership proof, public canonical verification and fixed protocol payload precede submission; concurrent repeats dedupe", async () => {
  const calls = []
  let f
  f = fixture(
    async (url, options) => {
      calls.push({ url, options })
      if (url.endsWith("indexnow-key.txt")) return new Response(f.INDEXNOW_KEY)
      if (url === change.url)
        return new Response(
          `<link href="${change.url}" rel="canonical"><meta content="index, follow" name="robots">`,
          { headers: { "content-type": "text/html" } }
        )
      assert.equal(url, "https://api.indexnow.org/indexnow")
      const payload = JSON.parse(options.body)
      assert.equal(payload.host, "www.koveatouch.com")
      assert.equal(payload.key, f.INDEXNOW_KEY)
      assert.equal(payload.urlList[0], change.url)
      assert.equal(options.redirect, "manual")
      return new Response("", { status: 202 })
    },
    { INDEXNOW_SUBMISSION_SECRET: secret, INDEXNOW_ENABLED: "true" }
  )
  const results = await Promise.all([
    f.POST(request({ approved: true, changes: [change] })),
    f.POST(request({ approved: true, changes: [change] })),
  ])
  assert.ok(results.every((result) => result.status === 200))
  assert.equal(calls.length, 3)
  const repeat = await f.POST(request({ approved: true, changes: [change] }))
  assert.equal((await repeat.json()).verificationPending, true)
  assert.equal(calls.length, 3)
})
test("bad proof, noindex, noncanonical pages, redirects and outages never reach IndexNow", async () => {
  for (const mode of [
    "key",
    "noindex",
    "header",
    "canonical",
    "redirect",
    "outage",
  ]) {
    let f,
      submitted = false
    f = fixture(async (url) => {
      if (url.endsWith("indexnow-key.txt"))
        return new Response(mode === "key" ? "wrong" : f.INDEXNOW_KEY)
      if (url.includes("api.indexnow")) {
        submitted = true
        return new Response()
      }
      return new Response(
        `<link rel="canonical" href="${
          mode === "canonical" ? origin : change.url
        }"><meta name="robots" content="${
          mode === "noindex" ? "none" : "index"
        }">`,
        {
          status: mode === "redirect" ? 302 : mode === "outage" ? 503 : 200,
          headers: {
            "content-type": "text/html",
            "x-robots-tag": mode === "header" ? "noindex" : "",
          },
        }
      )
    })
    await assert.rejects(() => f.submitApprovedChanges([change]))
    assert.equal(submitted, false, mode)
  }
})
test("approved removals require public 404/410 and oversized bodies fail closed", async () => {
  let f,
    sent = 0
  f = fixture(async (url) =>
    url.endsWith("indexnow-key.txt")
      ? new Response(f.INDEXNOW_KEY)
      : url.includes("api.indexnow")
      ? (sent++, new Response())
      : new Response("Not Found", { status: 404 })
  )
  assert.equal(
    await f.submitApprovedChanges([{ ...change, action: "deleted" }]),
    200
  )
  assert.equal(sent, 1)
  await assert.rejects(() =>
    f.limitedJson(request({ padding: "x".repeat(33000) }))
  )
})
test("ownership route serves the public key as plain UTF-8 without submission credentials", async () => {
  const f = fixture()
  const module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/app/indexnow-key.txt/route.ts"), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module, exports: module.exports, Response, require: () => f })
  const response = module.exports.GET()
  assert.equal(await response.text(), f.INDEXNOW_KEY)
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8")
  assert.equal(response.headers.get("cache-control"), "no-store")
  const middleware = fs.readFileSync(path.join(__dirname, "../src/middleware.ts"), "utf8")
  assert.ok(middleware.includes('pathname === "/indexnow-key.txt"'))
})
test("bounded submission rate applies before repeated network validation", async () => {
  let calls = 0
  const f = fixture(async () => { calls++; throw Error("unavailable") })
  for (let i = 0; i < 10; i++) await assert.rejects(() => f.submitApprovedChanges([{ ...change, url: origin + `/us/products/cleanser-${i}` }]))
  assert.equal(await f.submitApprovedChanges([change]), 429)
  assert.equal(calls, 10)
})
