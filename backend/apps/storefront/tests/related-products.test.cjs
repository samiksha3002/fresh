const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const ts = require('typescript')
const source = fs.readFileSync(require('node:path').join(__dirname, '../src/modules/products/components/related-products/actions.tsx'), 'utf8')
function load(listProducts) {
  const module = { exports: {} }
  const mocks = {
    '@lib/data/products': { listProducts },
    '@lib/data/regions': { getRegion: async country => ({ id: country }) },
    '../product-preview': { __esModule: true, default: async ({ product, region }) => ({ product: product.id, region: region.id }) },
  }
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module, exports: module.exports, require: key => { assert.ok(mocks[key], key); return mocks[key] } })
  return module.exports.loadRelatedProducts
}
const product = (id, categories = ['cat_a'], priced = true) => ({ id, handle: id, categories: categories.map(id => ({ id })), variants: [{ calculated_price: priced ? { calculated_amount: 0 } : null }] })
for (const countryCode of ['us', 'gb', 'au']) test(`${countryCode}: exhausts categories before catalog, excludes current/category repeats and unpriced products`, async () => {
  const calls = []
  const loadPage = load(async input => {
    calls.push(input)
    if (input.queryParams.id) return { response: { products: [product('prod_current')] } }
    if (input.queryParams.category_id) return { response: { products: [product('prod_current'), product('prod_same')] }, nextPage: null }
    return { response: { products: [product('prod_same'), product('prod_other', ['cat_b']), product('prod_unpriced', ['cat_c'], false)] }, nextPage: null }
  })
  const first = await loadPage('prod_current', countryCode)
  assert.deepEqual(Array.from(first.items, p => p.id), ['prod_same'])
  assert.equal(first.cursor.phase, 'catalog')
  const second = await loadPage('prod_current', countryCode, first.cursor)
  assert.deepEqual(Array.from(second.items, p => p.id), ['prod_other'])
  assert.equal(second.cursor, null)
  assert.ok(calls.every(call => call.countryCode === countryCode))
  assert.equal(calls[1].queryParams.limit, 12)
  assert.equal(calls[1].queryParams.order, 'id')
})
test('empty and uncategorized products continue through bounded catalog pages', async () => {
  const loadPage = load(async input => input.queryParams.id
    ? { response: { products: [product('prod_current', [])] } }
    : { response: { products: [] }, nextPage: 2 })
  const result = await loadPage('prod_current', 'us')
  assert.equal(result.cursor.phase, 'catalog')
  assert.equal(result.cursor.page, 2)
})
test('invalid cursors and product IDs are rejected before fetching', async () => {
  const page = load(() => { throw Error('Must not fetch') })
  for (const cursor of [{ phase: 'catalog', page: -1 }, { phase: 'catalog', page: 1.2 }, { phase: 'invalid', page: 1 }]) await assert.rejects(page('prod_current', 'us', cursor), /Invalid/)
  await assert.rejects(page('../private', 'us'), /Invalid/)
})

function loadInitial(listProducts) {
  const file = require('node:path').join(__dirname, '../src/modules/products/components/related-products/initial.ts')
  const module = { exports: {} }
  const mocks = { 'server-only': {}, 'next/navigation': { unstable_rethrow() {} }, '@lib/data/products': { listProducts } }
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module, exports: module.exports, require: key => { assert.ok(mocks[key], key); return mocks[key] } })
  return module.exports.getInitialRelatedProducts
}
test('server batch is one read of four priced neighbours, excludes the current product and wraps around', async () => {
  const rows = ['prod_1', 'prod_2', 'prod_3', 'prod_4', 'prod_5', 'prod_6'].map(id => product(id, ['cat_a'], id !== 'prod_5'))
  const calls = []
  const initial = loadInitial(async input => { calls.push(input); return { response: { products: rows } } })
  assert.deepEqual(Array.from(await initial(product('prod_4'), 'gb'), p => p.id), ['prod_6', 'prod_1', 'prod_2', 'prod_3'])
  assert.deepEqual(Array.from(await initial(product('prod_missing'), 'gb'), p => p.id), ['prod_1', 'prod_2', 'prod_3', 'prod_4'])
  assert.equal(calls.length, 2)
  assert.equal(calls[0].countryCode, 'gb')
  assert.deepEqual(Array.from(calls[0].queryParams.category_id), ['cat_a'])
  await initial(product('prod_4', []), 'gb')
  assert.equal(calls[2].queryParams.category_id, undefined)
})
test('a failed server batch leaves the client loader in charge', async () => {
  assert.equal((await loadInitial(async () => { throw Error('backend unavailable') })(product('prod_1'), 'us')).length, 0)
})
