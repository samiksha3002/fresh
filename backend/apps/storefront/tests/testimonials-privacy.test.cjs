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
const proxyPath='backend/apps/storefront/src/app/api/testimonials/route.ts'
for (const failed of [false,true]) test(`anonymous proxy ${failed?'sanitizes upstream failure':'independently allowlists upstream records'}`,async()=>{
  const route=load(proxyPath,{fetch:async()=>({ok:!failed,status:failed?400:200,json:async()=>failed?{error:row}:{testimonials:[row],private:row}})}, {'next/server':{NextResponse:{json:(body,options)=>({body:JSON.parse(JSON.stringify(body)),options})}}})
  const output=await route.GET()
  assert.deepEqual(output.body,failed?{error:'Failed to load testimonials'}:{testimonials:[publicRow]})
  assert.equal(output.options.headers['Cache-Control'],'no-store')
})

for (const [name, payload] of [["empty reviews", {testimonials:[]}], ["malformed collection", {testimonials:{customer_email:"synthetic@example.invalid"}}]]) {
  test(`anonymous proxy handles ${name} without private data`, async () => {
    const route = load(proxyPath, {fetch:async()=>({ok:true, status:200, json:async()=>payload})}, {"next/server":{NextResponse:{json:(body,options)=>({body:JSON.parse(JSON.stringify(body)),options})}}})
    const output = await route.GET()
    assert.deepEqual(output.body, Array.isArray(payload.testimonials) ? {testimonials:[]} : {error:"Failed to load testimonials"})
  })
}
test("anonymous proxy hides network errors", async () => {
  const route = load(proxyPath, {fetch:async()=>{throw Error("synthetic private diagnostic")}}, {"next/server":{NextResponse:{json:(body,options)=>({body:JSON.parse(JSON.stringify(body)),options})}}})
  const output = await route.GET()
  assert.deepEqual(output.body, {error:"Failed to load testimonials"})
  assert.equal(output.options.status, 500)
})

test("product review reads forward only the encoded product filter", async () => {
  let destination
  const route = load(proxyPath, {URL, fetch:async url=>{destination=url;return {ok:true,json:async()=>({testimonials:[]})}}}, {"next/server":{NextResponse:{json:(body,options)=>({body,options})}}})
  await route.GET({url:"https://store.invalid/api/testimonials?product_id=prod%26test&customer_email=private"})
  assert.equal(destination,"https://backend.invalid/store/testimonials?product_id=prod%26test")
})
