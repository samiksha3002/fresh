const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")
const root = path.resolve(__dirname, "../src")
function load(file, dependencies) {
  const module = { exports: {} }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"), {compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText, {module,exports:module.exports,require:name=>dependencies[name] ?? (name === "react/jsx-runtime" ? require(name) : undefined)})
  return module.exports
}
test("information pages get their own regional metadata and only configured equivalents", async () => {
  const {informationMetadata} = load("lib/data/information-metadata.ts", {
    "server-only":{}, "next/navigation":{notFound:()=>{throw Error("NOT_FOUND")}},
    "./regional-indexing":{getRegionalCountries:async()=>["us","gb","au"]},
    "@lib/util/regional-alternates":{regionalAlternates:(route,countries)=>({route,countries})},
  })
  for(const country of ["us","gb","au"]) for(const route of ["about","shipping-policy","refund-policy","privacy-policy","terms-of-service"]) {
    const result = await informationMetadata(country,route,"Information","Description")
    assert.equal(result.alternates.route.countryCode,country)
    assert.equal(result.alternates.route.segments[0],route)
    assert.equal(result.alternates.countries.length,3)
    const layout=fs.readFileSync(path.join(root,`app/[countryCode]/(main)/${route}/layout.tsx`),"utf8")
    assert.ok(layout.includes(`"${route}"`))
  }
  await assert.rejects(informationMetadata("de","about","About","Description"),/NOT_FOUND/)
})

test("unverified consultation page is titled and excluded from search", () => {
  const { metadata } = load("app/[countryCode]/(main)/dermatologist-consultation/page.tsx", {})
  assert.match(metadata.title, /Consultation \| Kovea Touch$/)
  assert.equal(metadata.robots.index, false)
  assert.equal(metadata.robots.follow, true)
})
test("About page has exactly one main heading", () => {
  const source = fs.readFileSync(path.join(root, "app/[countryCode]/(main)/about/page.tsx"), "utf8")
  assert.equal(source.split("<h1").length - 1, 1)
})
