const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
const approved = require("../src/lib/util/regional-product-seo.json")

function load(file, mocks) {
  const module = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync(path.join(root, file), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    assert.ok(Object.hasOwn(mocks, name), `Unexpected dependency ${name}`)
    return mocks[name]
  } })
  return module.exports
}
const { getProductSeo, productMetaDescription } = load("lib/util/product-seo.ts", { "./regional-product-seo.json": approved })

test("75 approved pairs have unique titles and descriptions and exact region scoping", () => {
  const entries = Object.values(approved).flatMap(value => Object.values(value))
  assert.equal(Object.keys(approved).length, 25)
  assert.equal(entries.length, 75)
  for (const key of ["title", "description"]) assert.equal(new Set(entries.map(r => r[key])).size, 75)
  for (const [handle, markets] of Object.entries(approved)) {
    assert.deepEqual(Object.keys(markets).sort(), ["au", "gb", "us"])
    for (const [country, expected] of Object.entries(markets)) assert.equal(getProductSeo(handle, country, "Unchanged product title").title, expected.title)
    assert.equal(getProductSeo(handle, "ca", "Unchanged product title").title, "Unchanged product title | Kovea Touch")
  }
})

const heldHandles = ["kojiglo-forte-cream-pigmentation", "cos-de-baha-retinol-serum-2-5", "depiwhite-cream-dark-spots-discoloration", "k-secret-seoul-1988-eye-cream-retinal-liposome-4-fermented-bean", "fixderma-4-kojic-acid-brightening-lip-balm-spf-50", "minimalist-vitamin-k-retinal-1-eye-cream", "beauty-of-joseon-revive-eye-serum-ginseng-retinal"]
test("all 21 held pairs and unrelated/inherited keys retain their fallback", () => {
  for (const handle of [...heldHandles, "unrelated-product", "toString", "constructor", "__proto__"]) for (const country of ["us", "gb", "au"]) {
    const result = getProductSeo(handle, country, "Original Product")
    assert.equal(result.title, "Original Product | Kovea Touch")
    assert.match(result.description, /^Shop Original Product at Kovea Touch\./)
  }
  assert.equal(getProductSeo(Object.keys(approved)[0], "toString", "Original").description, productMetaDescription("Original"))
})

for (const country of ["us", "gb", "au"]) test(`${country}: metadata preserves product data, canonical/hreflang and Open Graph images`, async () => {
  for (const handle of [...Object.keys(approved), ...heldHandles]) {
    const product = { id: "fixture", handle, title: "Original Product", description: "Original body", thumbnail: "https://example.com/image.png", variants: [{ inventory_quantity: 8, calculated_price: { calculated_amount: 12.7 } }] }
    const before = JSON.stringify(product)
    const alternates = { canonical: `https://www.koveatouch.com/${country}/products/${handle}`, languages: { "en-US": `https://www.koveatouch.com/us/products/${handle}`, "en-GB": `https://www.koveatouch.com/gb/products/${handle}`, "en-AU": `https://www.koveatouch.com/au/products/${handle}` } }
    const page = load("app/[countryCode]/(main)/products/[handle]/page.tsx", {
      "react/jsx-runtime": {}, "react": { cache: fn => fn },
      "@lib/util/structured-data": {}, "@lib/util/regional-alternates": { regionalAlternates: () => alternates },
      "@lib/util/product-seo": { getProductSeo }, "@lib/util/canonical-url": {}, "@lib/util/product-jsonld": {},
      "@lib/data/regional-indexing": { getProductCountries: async () => ["us", "gb", "au"] },
      "next/navigation": { notFound: () => { throw Error("404") } },
      "@lib/data/products": { listProducts: async () => ({ response: { products: [product] } }) },
      "@lib/data/regions": { getRegion: async () => ({ id: country }) },
      "@modules/products/templates": {},
    })
    const meta = await page.generateMetadata({ params: Promise.resolve({ countryCode: country, handle }), searchParams: Promise.resolve({}) })
    const expected = getProductSeo(handle, country, product.title, product.description)
    assert.equal(meta.title, expected.title)
    assert.equal(meta.description, expected.description)
    assert.equal(meta.openGraph.title, expected.title)
    assert.equal(meta.openGraph.description, expected.description)
    assert.equal(meta.alternates, alternates)
    assert.equal(meta.openGraph.url, alternates.canonical)
    assert.equal(meta.openGraph.images[0], product.thumbnail)
    assert.equal(JSON.stringify(product), before)
  }
})

test("fallback descriptions reuse product copy, skip labels and instructions, and stay within snippet length", () => {
  const copy = "A lightweight gel cleanser with niacinamide for combination and oily skin."
  assert.equal(productMetaDescription("Gel Cleanser", `Description:\nGel Cleanser\n${copy}\nHow to use\nMassage onto wet skin.`), copy)
  assert.equal(productMetaDescription("Gel Cleanser", `Gel Cleanser\nHow to use:\nMassage onto wet skin and rinse thoroughly with water afterwards.\nBenefits\n${copy}`), copy)
  for (const empty of [undefined, null, "", "Description", "Key Features & Benefits", "Gel Cleanser", "Legal Disclaimer: Images are for illustrative purposes only and packaging may vary."]) {
    assert.match(productMetaDescription("Gel Cleanser:", empty), /^Shop Gel Cleanser at Kovea Touch\./)
  }
  assert.match(productMetaDescription("Gel Cleanser", "Yeh cleanser oily skin ke liye banaya gaya hai aur skin ko clean karta hai."), /^Shop /)
  for (const long of [`${copy} ${copy} ${copy}`, "word ".repeat(80)]) {
    const result = productMetaDescription("Gel Cleanser", long)
    assert.ok(result.length >= 50 && result.length <= 155)
    assert.match(result, /[.…]$/)
  }
})
