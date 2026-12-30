const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const root = path.resolve(__dirname, "../src/modules")
const read = file => fs.readFileSync(path.join(root, file), "utf8")

// These product types have no catalog category, so their store URLs list every product.
const unfiltered = [
  "azelaic-acid", "brighteners", "cleansers-body-washes", "exfoliants", "hydroquinone-break-products",
  "moisturizers", "serums-retinoids", "toners-essense-ampoule", "vitamin-c-antioxidant",
]
test("menu, hero and footer do not link to product types that return the whole store", () => {
  for (const file of ["layout/templates/nav/index.tsx", "home/components/hero/index.tsx", "layout/templates/footer/index.tsx"]) {
    for (const type of unfiltered) assert.ok(!read(file).includes(`category=${type}`), `${file}: ${type}`)
  }
  const lists = read("../lib/util/storefront-navigation.ts")
  for (const type of unfiltered) assert.ok(!lists.includes(`category=${type}`), type)
  assert.ok(lists.includes('"/store?category=sunscreens"'))
  assert.ok(read("layout/templates/nav/index.tsx").includes('href="/categories/hair-loss/care"'))
})

test("links with a matching populated category go straight to it instead of through a redirect", () => {
  const footer = read("layout/templates/footer/index.tsx"), grid = read("home/components/local-grid/index.tsx")
  for (const old of ["concern=aging", "concern=acne-texture"]) assert.ok(!footer.includes(old))
  for (const direct of ["/categories/aging", "/categories/acne"]) assert.ok(footer.includes(`"${direct}"`))
  assert.ok(!grid.includes("/store?"))
  assert.equal(grid.split('"/categories/hair-loss/care"').length - 1, 3)
})
