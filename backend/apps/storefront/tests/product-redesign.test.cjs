const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '../src')
function harness(file, mocks = {}, globals = {}) {
  let cursor = 0
  const state = [], refs = [], effects = []
  const react = {
    useState(initial) {
      const index = cursor++
      if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
      return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value }]
    },
    useRef(value) { const index = cursor++; return refs[index] ||= { current: value } },
    useMemo: fn => fn(), useCallback: fn => fn, useEffect(fn) { effects.push(fn) },
  }
  const module = { exports: {} }
  const jsx = (type, props) => ({ type, props })
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText, { module, exports: module.exports, console, URLSearchParams, ...globals, require(name) {
    if (name in mocks) return mocks[name]
    if (name === 'react') return react
    if (name === '@lib/util/product') {
      const real = { exports: {} }
      vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, 'lib/util/product.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: real, exports: real.exports })
      return real.exports
    }
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx }
    if (name === '@medusajs/ui') return { Button: 'button' }
    if (name === 'lodash') return { isEqual: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
    return { __esModule: true, default: name }
  } })
  return { render(props) { cursor = 0; effects.length = 0; return module.exports.default(props) }, refs, runEffects() { effects.forEach(fn => fn()) } }
}
function nodes(value) {
  if (!value || typeof value !== 'object') return []
  if (Array.isArray(value)) return value.flatMap(nodes)
  return [value, ...nodes(value.props?.children)]
}
const find = (tree, key, value) => nodes(tree).find(node => node.props?.[key] === value)
for (const countryCode of ['us', 'gb', 'au']) {
  test(`${countryCode}: quantity, variant, SKU, cart and Buy Now use the selected regional variant`, async () => {
    const calls = [], navigation = []
    const variants = ['Small', 'Large'].map((value, i) => ({ id: `variant_${i}`, title: value, sku: `sku_${i}`, options: [{ option_id: 'size', value }], manage_inventory: true, inventory_quantity: 3, calculated_price: { calculated_amount: 10 + i } }))
    const product = { id: 'prod_fixture', variants, options: [{ id: 'size', title: 'Size' }] }
    const h = harness('modules/products/components/product-actions/index.tsx', {
      'next/navigation': { useParams: () => ({ countryCode }), usePathname: () => `/${countryCode}/products/fixture`, useSearchParams: () => new URLSearchParams('v_id=variant_1'), useRouter: () => ({ push: url => navigation.push(url) }) },
      '@lib/hooks/use-in-view': { useIntersection: () => true },
      '@lib/util/add-to-cart': { recentlyAdded: () => false, addToCart: async input => { calls.push(JSON.parse(JSON.stringify(input))); return { id: 'cart_in_memory' } } },
      '@lib/util/ecommerce': { productViewData: () => ({}), cartEcommerceData: () => ({}), trackEcommerce() {} },
    })
    let tree = h.render({ product })
    assert.ok(JSON.stringify(tree).includes('sku_1'))
    find(tree, 'aria-label', 'Increase quantity').props.onClick()
    tree = h.render({ product })
    assert.equal(find(tree, 'aria-label', 'Quantity').props.value, 2)
    await find(tree, 'data-testid', 'add-product-button').props.onClick()
    assert.deepEqual(calls[0], { variantId: 'variant_1', quantity: 2, countryCode })
    tree = h.render({ product })
    await find(tree, 'data-testid', 'buy-now-button').props.onClick()
    assert.deepEqual(navigation, [`/${countryCode}/checkout`])
    const select = nodes(tree).find(node => node.props?.updateOption)
    select.props.updateOption('size', 'Small')
    tree = h.render({ product })
    await find(tree, 'data-testid', 'add-product-button').props.onClick()
    assert.equal(calls.at(-1).variantId, 'variant_0')
  })
  for (const condition of ['out-of-stock', 'no-regional-price']) test(`${countryCode}: ${condition} disables desktop, mobile and Buy Now`, async () => {
    let writes = 0
    const variant = { id: 'variant_0', options: [], manage_inventory: true, inventory_quantity: condition === 'out-of-stock' ? 0 : 3, calculated_price: condition === 'no-regional-price' ? null : { calculated_amount: 10 } }
    const h = harness('modules/products/components/product-actions/index.tsx', {
      'next/navigation': { useParams: () => ({ countryCode }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(), useRouter: () => ({}) },
      '@lib/hooks/use-in-view': { useIntersection: () => false },
      '@lib/util/add-to-cart': { recentlyAdded: () => false, addToCart: async () => { writes++ } },
      '@lib/util/ecommerce': { productViewData: () => ({}) },
    })
    const tree = h.render({ product: { id: 'prod_fixture', variants: [variant] } })
    const button = find(tree, 'data-testid', 'add-product-button')
    assert.equal(button.props.disabled, true)
    assert.equal(find(tree, 'data-testid', 'buy-now-button').props.disabled, true)
    assert.equal(nodes(tree).find(node => node.props?.handleAddToCart).props.inStock, false)
    await button.props.onClick()
    assert.equal(writes, 0)
  })
}
test('only a real variant choice changes the product URL', () => {
  const visit = (values, query = '') => {
    const replaced = []
    const variants = values.map((value, i) => ({ id: `variant_${i}`, options: [{ option_id: 'size', value }], calculated_price: { calculated_amount: 10 } }))
    const h = harness('modules/products/components/product-actions/index.tsx', {
      'next/navigation': { useParams: () => ({ countryCode: 'us' }), usePathname: () => '/us/products/fixture', useSearchParams: () => new URLSearchParams(query), useRouter: () => ({ replace: url => replaced.push(url) }) },
      '@lib/hooks/use-in-view': { useIntersection: () => true },
      '@lib/util/add-to-cart': { recentlyAdded: () => false, addToCart() {} },
      '@lib/util/ecommerce': { productViewData: () => ({}) },
    })
    const props = { product: { id: 'prod_fixture', variants, options: [{ id: 'size', title: 'Size' }] } }
    const tree = h.render(props)
    h.runEffects()
    return { replaced, h, props, tree }
  }
  // A single variant is preselected, so the page must not navigate again.
  const single = visit(['One Size'])
  assert.deepEqual(single.replaced, [])
  assert.equal(find(single.tree, 'data-testid', 'add-product-button').props.disabled, false)

  const multi = visit(['Small', 'Large'])
  assert.deepEqual(multi.replaced, [])
  nodes(multi.tree).find(node => node.props?.updateOption).props.updateOption('size', 'Large')
  multi.h.render(multi.props)
  multi.h.runEffects()
  assert.deepEqual(multi.replaced, ['/us/products/fixture?v_id=variant_1'])
})
test('multi-image gallery switches images and persists/removes wishlist without catalog writes', () => {
  const store = new Map()
  const h = harness('modules/products/components/product-gallery/index.tsx', { '@lib/util/image-loader': { optimizedImage: src => src }, 'next/image': { __esModule: true, default: 'img' } }, {
    localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) }, location: { pathname: '/us/products/fixture' },
  })
  const props = { productId: 'prod_fixture', title: 'A very long product title '.repeat(8), images: [{ url: '/one.png' }, { url: '/two.png' }] }
  let tree = h.render(props)
  find(tree, 'aria-label', 'Select image 2').props.onClick()
  tree = h.render(props)
  assert.equal(find(tree, 'aria-label', 'Select image 2').props['aria-pressed'], true)
  const main = find(tree, 'aria-label', 'Open fullscreen product image')
  assert.equal(nodes(main).find(node => node.type === 'img').props.src, '/two.png')
  find(tree, 'aria-label', 'Save to wishlist').props.onClick()
  assert.equal(JSON.parse(store.get('kovea-wishlist'))[0].id, 'prod_fixture')
  tree = h.render(props)
  find(tree, 'aria-label', 'Remove from wishlist').props.onClick()
  assert.deepEqual(JSON.parse(store.get('kovea-wishlist')), [])
})
test('missing images render an accessible placeholder and disable fullscreen', () => {
  const h = harness('modules/products/components/product-gallery/index.tsx')
  const tree = h.render({ productId: 'prod_missing', title: 'Missing optional data', images: [] })
  assert.equal(find(tree, 'aria-label', 'Open fullscreen product image').props.disabled, true)
  assert.ok(JSON.stringify(tree).includes('No product image available'))
})
