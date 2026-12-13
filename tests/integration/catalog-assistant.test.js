const test=require('node:test');
const assert=require('node:assert/strict');
const draft=require('../../public/catalog-assistant');
const products=[{id:'42',title:'Model A',type:'storage',price:3500}];
const run=input=>draft(input,products,[{id:'b',name:'Crucial'}],['storage','gpu','laptop']);
const listing={title:'New SSD',brand:'crucial',category:'storage',price:0};
test('draft resolves brand names, preserves image URLs and accepts zero EGP',()=>{
  const url='https://example.org/image?size=900,800';
  const {patch}=run({...listing,images:[url,url]});
  assert.equal(patch.companyId,'b');
  assert.equal(patch.price,'0');
  assert.equal(patch.images,url);
});
test('partial edit changes only the requested field and leaves inventory untouched',()=>{
  assert.deepEqual(run({id:'42',price:3700}).patch,{price:'3700'});
  assert.equal(products[0].price,3500);
});
test('reject ambiguous, incomplete and privileged changes',()=>{
  for(const data of [{id:'missing',price:1},{id:'42',category:'gpu'},{...listing,title:'MODEL A'},
    {...listing,brand:'unknown'},{...listing,images:['javascript:void(0)']},{...listing,price:-2},
    {...listing,price:undefined},{...listing,admin:true},{id:'42',delete:true},{id:'42'}])
    assert.throws(()=>run(data));
});
test('browser tools require the current admin and cannot issue writes',async()=>{
  const tools=[],box={hidden:true};
  const price={value:'3500'};
  const context={formatManualSpecs:()=>'',window:{appUser:{role:'admin'}},document:{
    getElementById:id=>id==='catalog-assistant'?box:{elements:{namedItem:()=>price,category:{options:[{value:'storage'}]}}},
    modelContext:{registerTool:tool=>tools.push(tool)}},state:{products,companies:[]}};
  require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../../public/catalog-assistant'),'utf8'),context);
  context.window.enableCatalogAssistant();
  assert.deepEqual(tools.map(t=>t.name),['nour_catalog_search','nour_catalog_prepare']);
  assert.equal(JSON.parse((await tools[0].execute({query:'model'})).content[0].text).total,1);
  const review={hidden:true,scrollIntoView(){}};
  const form={elements:{namedItem:()=>price}};
  context.document.getElementById=id=>id==='product-form'?form:review;
  // Use the form already captured by the assistant.
  context.document.querySelector=()=>null;
  context.validateManualSpecsFormat=()=>'';
  context.showAdminView=()=>{};
  context.startEditingProduct=id=>assert.equal(id,'42');
  context.toggleCategoryFields=()=>{};
  const prepared=await tools[1].execute({id:'42',price:3800});
  assert.equal(JSON.parse(prepared.content[0].text).saved,false);
  assert.equal(price.value,'3800');
  assert.equal(review.hidden,false);
  assert.equal(products[0].price,3500);
  context.window.appUser=null;
  for(const tool of tools)assert.equal((await tool.execute({id:'42',price:10})).isError,true);
});
