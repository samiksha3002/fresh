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
  assert.ok(read("layout/templates/nav/index.tsx").includes('href="/store?category=sunscreens"'))
  assert.ok(read("layout/templates/nav/index.tsx").includes('href="/categories/hair-loss/care"'))
})
