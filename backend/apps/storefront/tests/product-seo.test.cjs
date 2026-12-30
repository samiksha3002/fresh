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
const intros = require("../src/lib/util/product-intros.json")
const { getProductIntro, getProductSeo, productMetaDescription } = load("lib/util/product-seo.ts", { "./product-intros.json": intros, "./regional-product-seo.json": approved, "./market-name": load("lib/util/market-name.ts", {}) })

test("315 approved pairs have unique titles and descriptions and exact region scoping", () => {
  const entries = Object.values(approved).flatMap(value => Object.values(value))
  assert.equal(Object.keys(approved).length, 105)
  assert.equal(entries.length, 315)
  for (const key of ["title", "description"]) assert.equal(new Set(entries.map(r => r[key])).size, 315)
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
    assert.equal(result.title, `Original Product | Kovea Touch ${{ us: "US", gb: "UK", au: "AU" }[country]}`)
    assert.match(result.description, /^Shop Original Product at Kovea Touch\./)
  }
  assert.equal(getProductSeo(Object.keys(approved)[0], "toString", "Original").description, productMetaDescription("Original"))
})

for (const country of ["us", "gb", "au"]) test(`${country}: metadata preserves product data, canonical/hreflang and Open Graph images`, async () => {
  for (const handle of [...Object.keys(approved), ...heldHandles]) {
    const product = { id: "fixture", handle, status: "published", title: "Original Product", description: "Original body", thumbnail: "https://example.com/image.png", variants: [{ inventory_quantity: 8, calculated_price: { calculated_amount: 12.7 } }] }
    const before = JSON.stringify(product)
    const alternates = { canonical: `https://www.koveatouch.com/${country}/products/${handle}`, languages: { "en-US": `https://www.koveatouch.com/us/products/${handle}`, "en-GB": `https://www.koveatouch.com/gb/products/${handle}`, "en-AU": `https://www.koveatouch.com/au/products/${handle}` } }
    const page = load("app/[countryCode]/(main)/products/[handle]/page.tsx", {
      "react/jsx-runtime": {}, "react": { cache: fn => fn },
      "@lib/util/structured-data": {}, "@lib/util/regional-alternates": { regionalAlternates: () => alternates },
      "@lib/util/product-seo": { getProductSeo }, "@lib/util/product-market-countries": load("lib/util/product-market-countries.ts", {}), "@lib/util/canonical-url": {}, "@lib/util/product-jsonld": {},
      "@lib/data/regional-indexing": { getRegionalCountries: async () => ["us", "gb", "au"] },
      "next/navigation": { notFound: () => { throw Error("404") } },
      "@lib/data/products": { listProducts: async () => ({ response: { products: [product] } }) },
      "@lib/data/regions": { getRegion: async () => ({ id: country }) },
      "@modules/products/templates": {}, "@lib/data/build-catalog": {},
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

test("approved descriptions fit the snippet length", () => {
  for (const [handle, markets] of Object.entries(approved)) for (const { description } of Object.values(markets)) {
    assert.ok(description.length >= 50 && description.length <= 165, `${handle}: ${description.length}`)
  }
})

test("medical claims and other brands' copy use the neutral description", () => {
  const neutral = /^Shop Brand Gel at Kovea Touch\./
  for (const claim of [
    "A daily gel that helps treat acne and prevents new breakouts from forming on the face.",
    "This lightweight serum fades dark spots and hyperpigmentation for a more even tone.",
    "A scalp solution used for hereditary hair loss and visible thinning at the crown.",
    "A shampoo that controls the fungus linked with dandruff, flakes and itching scalp.",
    "A clinically proven cream that relieves dryness and leaves skin soft all day long.",
    "A prescription lotion for the scalp supplied in a sixty millilitre bottle with pump.",
  ]) assert.match(productMetaDescription("Brand Gel", claim), neutral, claim)
  for (const safe of [
    "A gentle everyday face wash made for oily and acne-prone skin that rinses clean.",
    "A lightweight gel with 2% salicylic acid that leaves skin feeling smooth and healthy.",
  ]) assert.equal(productMetaDescription("Brand Gel", safe), safe)

  const named = "Brand Clarifying Treatment Toner combines exfoliating acids with willow bark water."
  assert.equal(productMetaDescription("Brand Clarifying Treatment Toner", named), named)
  assert.match(productMetaDescription("Brand Gel", named), neutral)
  assert.equal(productMetaDescription("Long ".repeat(20) + "Name"), "Shop " + "Long ".repeat(20) + "Name at Kovea Touch.")

  const cerave = "CeraVe Foaming Wash combines ceramides and niacinamide in a daily cleanser."
  assert.match(productMetaDescription("PanOxyl 10% Foaming Wash", cerave), /^Shop PanOxyl 10% Foaming Wash at Kovea Touch\./)
  assert.equal(productMetaDescription("CeraVe Foaming Wash", cerave), cerave)
  const loreal = "L\u2019Or\u00e9al Paris Bright Kit is a simple daily routine for dull-looking skin."
  assert.equal(productMetaDescription("L'Oreal Paris Bright Kit", loreal), loreal)
  assert.match(productMetaDescription("Brand Gel", loreal), neutral)
})

test("the neutral description names each market's currency and fits the snippet length", () => {
  const lines = ["us", "gb", "au"].map(country => getProductSeo("unrelated-product", country, "Original Product").description)
  assert.equal(new Set(lines).size, 3)
  for (const [index, currency] of ["USD", "GBP", "AUD"].entries()) {
    assert.ok(lines[index].includes(currency))
    assert.ok(lines[index].length <= 155)
  }
  assert.equal(getProductSeo("unrelated-product", "gb", "Long ".repeat(20) + "Name").description, "Shop " + "Long ".repeat(20) + "Name at Kovea Touch.")
})

test("each homepage has its own title and description within search result lengths", () => {
  const { getHomeSeo } = load("lib/util/home-seo.ts", {})
  const pages = ["us", "gb", "au"].map(getHomeSeo)
  for (const key of ["title", "description"]) assert.equal(new Set(pages.map(page => page[key])).size, 3)
  for (const page of pages) assert.ok(page.title.length <= 60 && page.description.length <= 155, page.title)
  assert.equal(getHomeSeo("constructor"), getHomeSeo("us"))
})

test("product and category titles name the market; unknown markets keep the plain shop name", () => {
  const { marketName } = load("lib/util/market-name.ts", {})
  assert.deepEqual(["us", "gb", "au", "ca", "constructor"].map(marketName), ["Kovea Touch US", "Kovea Touch UK", "Kovea Touch AU", "Kovea Touch", "Kovea Touch"])
})

test("product intros belong to approved products and make no treatment claims", () => {
  assert.equal(getProductIntro("bontress-pro-scalp-serum"), intros["bontress-pro-scalp-serum"])
  for (const handle of ["toString", "unrelated-product", "", null, undefined, ...heldHandles]) assert.equal(getProductIntro(handle), undefined)
  for (const [handle, intro] of Object.entries(intros)) {
    assert.ok(Object.hasOwn(approved, handle), handle)
    assert.ok(intro.length >= 50 && intro.length <= 145, `${handle}: ${intro.length}`)
    assert.doesNotMatch(intro, /See (?:US|UK|AU) price|dandruff|hair (?:fall|loss)|pigmentation|\b(?:treats?|cures?|regrow\w*|heals?)\b/i, handle)
  }
})

test("imported titles get their missing spaces and name the market", () => {
  const seo = (title, country = "gb") => getProductSeo("imported", country, title, null, {
    rs_source_product_id: "1", rs_publication_content_verified: true, seo_title: title,
    seo_description: "Explore this product at Kovea Touch. View the full ingredients and pack options.",
  }).title
  assert.equal(seo("ANUA Heartleaf Pore Control Cleansing Oil200ml | Kovea Touch"), "ANUA Heartleaf Pore Control Cleansing Oil 200ml | Kovea Touch UK")
  assert.equal(seo("Medicube Kojic Acid Turmeric Toner Pads70Pads | Kovea Touch", "us"), "Medicube Kojic Acid Turmeric Toner Pads 70 Pads | Kovea Touch US")
  assert.equal(seo("AESTURA Atobarrier365 Cream | Kovea Touch", "au"), "AESTURA Atobarrier365 Cream | Kovea Touch AU")
  assert.equal(seo("SKIN1004 Centella Light Cleansing Oil 200ml | Kovea Touch", "ca"), "SKIN1004 Centella Light Cleansing Oil 200ml | Kovea Touch")
})
