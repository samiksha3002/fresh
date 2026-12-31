const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

const root = path.join(__dirname, "../src")
const read = (file) => fs.readFileSync(path.join(root, file), "utf8")
function load(file, mocks = {}) {
  const module = { exports: {} }
  const { outputText } = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
  vm.runInNewContext(outputText, { module, exports: module.exports, require: (name) => mocks[name] ?? {} })
  return module.exports
}

test("the store's placeholder variant is not shown as a size or a choice", () => {
  const { variantLabel, isSimpleProduct } = load("lib/util/product.ts")
  for (const name of ["Default Title", "default variant", "Default", "", null, undefined]) assert.equal(variantLabel(name), "")
  for (const name of ["150ml", "Default Title Set"]) assert.equal(variantLabel(name), name)
  // The product page reads options only in part: one variant is enough to know.
  assert.equal(isSimpleProduct({ variants: [{}], options: [{ title: "Title" }] }), true)
  assert.equal(isSimpleProduct({ variants: [{}, {}], options: [{ values: [{}, {}] }] }), false)
})

test("the skin-care collection has a proper name", () => {
  const { collectionTitle } = load("lib/util/collection-title.ts")
  assert.equal(collectionTitle("skin-care"), "Skincare")
  assert.equal(collectionTitle("Winter Edit"), "Winter Edit")
})

test("the Sunscreens category lists sunscreens filed elsewhere; others are unchanged", async () => {
  const sunCare = load("lib/util/sun-care.ts")
  const product = (title, ...handles) => ({ title, categories: handles.map((handle) => ({ handle })) })
  const catalog = [
    product("Relief Sun SPF50+", "sunscreens"), product("Watery Sun Cream SPF 50+", "oily-skin"),
    product("Repair Balm SPF50", "dry"), product("Clay Mask", "oily-skin"),
  ]
  const { getCategoryListing } = load("lib/data/store-filters.ts", {
    react: { cache: (fn) => fn }, "@lib/util/store-filters": load("lib/util/store-filters.ts", { "./sun-care": sunCare }),
    "./discovery": { getDiscoveryCatalog: async () => catalog }, "./regions": { getRegion: async () => ({ id: "us" }) },
    "./regional-indexing": { listIndexableCategories: async () => [{ handle: "sunscreens", name: "Sunscreens" }] },
    "./catalog-page": { catalogPageNumber: () => 1, getCatalogPage: async (...args) => args },
    "@lib/util/sort-products": { sortProducts: (rows) => rows },
  })
  const listing = await getCategoryListing("us", undefined, undefined, { id: "pcat_sun", handle: "sunscreens" })
  assert.deepEqual(Array.from(listing.products, ({ title }) => title), ["Relief Sun SPF50+", "Watery Sun Cream SPF 50+"])
  assert.equal(listing.count, 2)
  assert.deepEqual(Array.from(await getCategoryListing("us", "2", "price_asc", { id: "pcat_1", handle: "acne" })), ["us", "2", "price_asc", "pcat_1"])
})

test("no button or link keeps the default blue", () => {
  for (const file of ["modules/checkout/components/single-page/index.tsx", "modules/checkout/components/single-page/styles.module.css"])
    assert.ok(!/#2563EB|#1D4ED8/i.test(read(file)), file)
  assert.match(read("styles/globals.css"), /--fg-interactive: #6f513b/)
})

test("the shipping policy does not send shoppers to weights that are not shown", () => {
  const policy = read("app/[countryCode]/(main)/shipping-policy/page.tsx")
  assert.ok(!/detail page/i.test(policy))
  assert.match(policy, /takes 15-20 days\./)
})

test("customers see Pay Later, the name checkout uses", () => {
  assert.match(read("lib/constants.tsx"), /pp_system_default: \{\s*title: "Pay Later"/)
  assert.ok(!/Manual Payment/.test(read("lib/constants.tsx")))
})
