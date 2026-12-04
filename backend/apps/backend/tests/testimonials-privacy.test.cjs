const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const ts = require(process.env.TEST_TYPESCRIPT_PATH || 'typescript')
const root = path.resolve(__dirname, '../../../..')
const fields = ['id','customer_name','rating','review','avatar','product_id','created_at']
const row = { id:'review_test', customer_name:'Display name', rating:5, review:'Synthetic review', avatar:null, product_id:'prod_test', created_at:'2026-01-01', customer_email:'synthetic@example.invalid', customer_id:'private', phone:'private', metadata:{private:true}, status:'approved', source:'admin', updated_at:'private', future_private_field:'private' }
const publicRow = Object.fromEntries(fields.map(key => [key,row[key]]))
function load(file, globals={}, deps={}) {
  const module = {exports:{}}
  const code = ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  vm.runInNewContext(code, {module,exports:module.exports,process:{env:{MEDUSA_BACKEND_URL:'https://backend.invalid',NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY:'pk_test'}},require:n=>deps[n]||{},...globals})
  return module.exports
}
function res() { return {statusCode:200,status(n){this.statusCode=n;return this},json(body){this.body=JSON.parse(JSON.stringify(body));return this}} }
const backendPath='backend/apps/backend/src/api/store/testimonials/route.ts'
test('anonymous backend returns exact allowlist, approved/product filters and unchanged ordering',async()=>{
  let args
  const original=JSON.stringify(row)
  const route=load(backendPath,{}, {'../../../modules/testimonials':{TESTIMONIALS_MODULE:'testimonials'}})
  const output=res()
  await route.GET({query:{product_id:'prod_test',status:'pending',fields:'*'},scope:{resolve:()=>({listTestimonials:async(...a)=>{args=a;return [row]}})}},output)
  assert.deepEqual(output.body,{testimonials:[publicRow]})
  assert.equal(JSON.stringify(args),JSON.stringify([{status:'approved',product_id:'prod_test'},{order:{created_at:'DESC'}}]))
  assert.equal(JSON.stringify(row),original)
})
test('submission retains authentication, pending moderation and private stored fields',async()=>{
  let stored
  const route=load(backendPath,{}, {'../../../modules/testimonials':{TESTIMONIALS_MODULE:'testimonials'}})
  const scope={resolve:()=>({createTestimonials:async data=>{stored=data;return data}})}
  const denied=res(); await route.POST({scope,body:row},denied); assert.equal(denied.statusCode,401)
  const output=res(); await route.POST({scope,body:row,auth_context:{actor_id:'customer_test'}},output)
  assert.equal(output.statusCode,201); assert.equal(stored.customer_email,row.customer_email); assert.equal(stored.status,'pending'); assert.equal(stored.is_featured,false)
})

test('anonymous unfiltered GET preserves all approved display records without private fields', async () => {
  const route = load(backendPath, {}, {'../../../modules/testimonials': {TESTIMONIALS_MODULE:'testimonials'}})
  const output = res()
  const rows = [row, {...row, id:'review_second', rating:3}]
  await route.GET({query:{}, scope:{resolve:()=>({listTestimonials:async filters=>{
    assert.equal(JSON.stringify(filters), JSON.stringify({status:'approved'}))
    return rows
  }})}}, output)
  assert.equal(output.body.testimonials.length, 2)
  assert.deepEqual(output.body.testimonials.map(r=>r.rating), [5,3])
  for (const result of output.body.testimonials) assert.deepEqual(Object.keys(result).sort(), [...fields].sort())
})

