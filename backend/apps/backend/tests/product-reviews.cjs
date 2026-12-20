const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const zod = require('@medusajs/framework/zod')
function route(service, run = async () => ({ result: { id: 'rev_pending' } })) {
  const module = { exports: {} }
  const mocks = {
    '@medusajs/framework/zod': zod,
    '../../../modules/testimonials': { TESTIMONIALS_MODULE: 'testimonials' },
    '../../../workflows/submit-product-review': { submitProductReviewWorkflow: () => ({ run }) },
  }
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/api/store/product-reviews/route.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText
  vm.runInNewContext(code, { module, exports: module.exports, require: name => { assert.ok(mocks[name], name); return mocks[name] } })
  const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this }, setHeader(name, value) { this[name] = value }, json(body) { this.body = body; return this } })
  return { ...module.exports, req: body => ({ body, query: { product_id: 'prod_current' }, scope: { resolve: () => service } }), response }
}
test('public reads only select approved product-mapped customer reviews, seven at a time', async () => {
  const service = {
    listAndCountTestimonials: async (filters, options) => {
      assert.equal(filters.status, 'approved'); assert.equal(filters.source, 'customer'); assert.equal(filters.product_id, 'prod_current'); assert.equal(options.take, 7)
      assert.ok(!options.select.includes('customer_email'))
      return [[{ id: 'rev_genuine' }], 1]
    },
    listProductInsights: async (filters, options) => { assert.equal(filters.status, 'approved'); assert.equal(filters.product_id, 'prod_current'); assert.equal(options.take, 7); return [{ id: 'insight' }] },
  }
  const r = route(service), res = r.response()
  await r.GET(r.req(), res)
  assert.equal(res.body.testimonials[0].id, 'rev_genuine')
  assert.equal(res.body.insights[0].id, 'insight')
  assert.equal(res['Cache-Control'], 'no-store')
})
test('anonymous review submission goes through moderation workflow with server-controlled fields', async () => {
  let received
  const r = route({}, async ({ input }) => { received = input; return { result: { id: 'pending' } } })
  const res = r.response()
  await r.POST(r.req({ product_id: 'prod_current', customer_name: ' Customer ', customer_email: 'CUSTOMER@example.invalid', rating: 4, review: 'An actual customer comment.', status: 'approved', source: 'admin', is_featured: true }), res)
  assert.equal(res.statusCode, 201)
  assert.equal(received.customer_name, 'Customer')
  assert.equal(received.customer_email, 'customer@example.invalid')
  for (const key of ['status', 'source', 'is_featured']) assert.equal(received[key], undefined)
  assert.equal(res.body.testimonial, undefined)
})
test('invalid ratings, names, product mapping, email, spam and oversized feedback are rejected', async () => {
  const valid = { product_id: 'prod_current', customer_name: 'Customer', customer_email: 'customer@example.invalid', rating: 5, review: 'A useful customer comment.' }
  const r = route({}, () => { throw Error('Must not persist invalid input') })
  for (const change of [{ rating: 1.2 }, { rating: 0 }, { rating: 6 }, { customer_name: ' ' }, { customer_email: 'invalid' }, { product_id: '' }, { website: 'spam' }, { review: 'x'.repeat(3001) }]) {
    const res = r.response()
    await r.POST(r.req({ ...valid, ...change }), res)
    assert.equal(res.statusCode, 400)
  }
})
