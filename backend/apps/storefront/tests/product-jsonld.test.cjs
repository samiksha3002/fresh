const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')
const moduleValue = { exports: {} }
vm.runInNewContext(ts.transpileModule(fs.readFileSync(require('node:path').join(__dirname, '../src/lib/util/product-jsonld.ts'), 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, {module:moduleValue,exports:moduleValue.exports,URL,Set})
const { productJsonLd, serializeProductJsonLd } = moduleValue.exports
const product = () => ({status:'published',title:'Cleanser',thumbnail:'https://example.com/a.jpg',images:[{url:'https://example.com/a.jpg'},{url:'javascript:bad'}],variants:[{sku:'real-sku',manage_inventory:true,inventory_quantity:3,calculated_price:{currency_code:'aud',calculated_amount:21.13}}]})
test('regional price, SKU, image and canonical are taken from verified fields', () => {
  const p=product(), s=productJsonLd(p,'au','https://www.koveatouch.com/au/products/cleanser')
  assert.equal(s.offers[0].price,21.13)
  assert.equal(s.offers[0].priceCurrency,'AUD')
  assert.equal(s.sku,'real-sku')
  assert.equal(s.image.length,1)
  assert.equal(s.url,s.offers[0].url)
  assert.equal(s.offers[0].availability,'https://schema.org/InStock')
  assert.equal(productJsonLd(p,'us',s.url),null)
  assert.equal(productJsonLd({...p,status:'draft'},'au',s.url),null)
})
test('availability distinguishes inventory, backorders and unknown stock', () => {
  for(const [changes,expected] of [[{inventory_quantity:0},'OutOfStock'],[{inventory_quantity:0,allow_backorder:true},'BackOrder'],[{manage_inventory:false},'InStock'],[{manage_inventory:undefined,inventory_quantity:undefined},undefined]]) {
    const p=product();Object.assign(p.variants[0],changes)
    assert.equal(productJsonLd(p,'au','https://example.com').offers[0].availability,expected&&`https://schema.org/${expected}`)
  }
})
test('invalid prices are suppressed, zero is valid, variants keep their own SKUs', () => {
  for(const amount of [NaN,Infinity,-1,'21.13',null]) {const p=product();p.variants[0].calculated_price.calculated_amount=amount;assert.equal(productJsonLd(p,'au','https://example.com'),null)}
  const p=product();p.variants[0].calculated_price.calculated_amount=0
  p.variants.push({...p.variants[0],sku:'second'})
  const s=productJsonLd(p,'au','https://example.com');assert.equal(s.offers[0].price,0);assert.equal(s.sku,undefined);assert.equal(s.offers[1].sku,'second')
})
test('no invented brand, ratings or script injection', () => {
  const p=product();p.metadata={brand:'Unverified',aggregateRating:5};p.title='</script><script>alert(1)</script>'
  let s=productJsonLd(p,'au','https://example.com');assert.equal(s.brand,undefined);assert.equal(s.aggregateRating,undefined);assert.equal(s.review,undefined)
  const encoded=serializeProductJsonLd(s);assert.ok(!encoded.includes('<'));assert.equal(JSON.parse(encoded).name,p.title)
  p.metadata.brand_verified=true;s=productJsonLd(p,'au','https://example.com');assert.equal(s.brand.name,'Unverified')
})
