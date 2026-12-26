const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript"),
  vm = require("node:vm")
function load(name) {
  const m = { exports: {} }
  vm.runInNewContext(
    ts.transpileModule(
      fs.readFileSync(
        path.join(__dirname, "../src/lib/util", name + ".ts"),
        "utf8"
      ),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } }
    ).outputText,
    {
      module: m,
      exports: m.exports,
      URL,
      Set,
      require: (v) => load(v.replace(/^\.\//, "")),
    }
  )
  return m.exports
}
test("editorial organization and person identities remain distinct", () => {
  const { organization, articleAuthor } = load("structured-data")
  assert.equal(articleAuthor("Kovea Touch")["@id"], organization["@id"])
  assert.equal(articleAuthor("Kovea Editorial")["@type"], "Organization")
  assert.equal(
    articleAuthor("Kovea Touch Editorial Team")["@type"],
    "Organization"
  )
  assert.equal(
    articleAuthor("Kovea Touch Editorial Team").name,
    "Kovea Touch Editorial Team"
  )
  assert.equal(articleAuthor("Jane Smith")["@type"], "Person")
  assert.ok(fs.existsSync(path.join(__dirname, "../public/brownlogo.png")))
})
test("regional breadcrumb positions and safe serialization", () => {
  for (const country of ["us", "gb", "au"]) {
    const s = load("structured-data").breadcrumbs(country, [
      { name: "Store", segments: ["store"] },
      { name: "</script>", segments: ["products", "cleanser"] },
    ])
    assert.equal(s.itemListElement[2].position, 3)
    assert.equal(
      s.itemListElement[2].item,
      `https://www.koveatouch.com/${country}/products/cleanser`
    )
    assert.ok(!load("product-jsonld").serializeProductJsonLd(s).includes("<"))
  }
})
test("manufacturer and MPN are suppressed unless verified", () => {
  const { productJsonLd } = load("product-jsonld")
  const p = {
    status: "published",
    title: "Cleanser",
    metadata: { manufacturer: "Supplier", mpn: "ABC-1" },
    variants: [
      { calculated_price: { currency_code: "usd", calculated_amount: 10 } },
    ],
  }
  let s = productJsonLd(p, "us", "https://example.com")
  assert.equal(s.manufacturer, undefined)
  assert.equal(s.mpn, undefined)
  assert.equal(s.sku, undefined)
  p.metadata.manufacturer_verified = true
  p.metadata.mpn_verified = true
  s = productJsonLd(p, "us", "https://example.com")
  assert.equal(s.manufacturer.name, "Supplier")
  assert.equal(s.mpn, "ABC-1")
  p.metadata.mpn = " "
  assert.equal(productJsonLd(p, "us", "https://example.com").mpn, undefined)
})
test("committed responsive assets have truthful width descriptors and valid WebP data", async () => {
  const { createRequire } = require("node:module")
  const sharp = createRequire(require.resolve("next/package.json"))("sharp")
  const folder = path.join(__dirname, "../public/images/hero/responsive")
  for (const file of fs.readdirSync(folder)) {
    const width = Number(file.match(/-(\d+)\.webp$/)[1])
    const data = await sharp(path.join(folder, file)).metadata()
    assert.equal(data.width, width, file)
    assert.equal(data.format, "webp")
  }
})
