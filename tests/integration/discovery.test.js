const test=require('node:test'),assert=require('node:assert/strict');
process.env.NODE_ENV='test';
process.env.SUPABASE_URL='https://mock.invalid';
process.env.SUPABASE_SERVICE_KEY='test';
const server=require('../../server');
test('bilingual discovery, sitemap, redirect, related products and merchant feed',async t=>{
 const original=global.fetch;
 const products=['Legion 5','Legion Pro','LOQ 15','LOQ 16','IdeaPad'].map((name,i)=>({
   id:'147a1f04-2c51-468e-ac49-07afdfbfb20'+i,type:'laptop',title:'Lenovo '+name,price:42000+i,
   brands:{name:'Lenovo'},images:['https://example.org/image.jpg'],specs_raw:{manual:{'Part Number':'ABC123'+i}},warranty:1
 }));
 products.push({...products[0],id:'147a1f04-2c51-468e-ac49-07afdfbfb209',brands:{name:'ASUS'},title:'ASUS TUF',images:[]});
 global.fetch=async uri=>{
   const u=new URL(uri);assert.equal(u.hostname,'mock.invalid');
   const data=u.pathname.endsWith('/products')?products.filter(p=>!u.searchParams.has('id')||u.searchParams.get('id').includes(p.id)!==u.searchParams.get('id').startsWith('neq.')):[];
   return Response.json(data);
 };
 t.after(()=>{global.fetch=original;server.close()});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const get=async path=>original('http://127.0.0.1:'+server.address().port+path,{redirect:'manual'});
 const body=async path=>{const r=await get(path);assert.equal(r.status,200,path);return r.text()};
 for(const path of ['/','/ar','/en/laptops','/ar/laptops/lenovo','/en/laptops/lenovo/legion','/ar/guides/lenovo-loq-vs-legion']){
   const page=await body(path);
   assert.ok(page.includes('hreflang="ar-EG"')&&page.includes('hreflang="en-EG"'),path);
   assert.ok(page.includes('rel="canonical" href="https://nourtecheg.com'+path+'"'),path);
   if(path.startsWith('/ar'))assert.ok(page.includes('dir="rtl"')&&page.includes('لابات'),path);
   if (path === '/' || path === '/ar') {
     // The homepage now features the four highest-priced laptops, not the first four database rows.
     const cards = [...page.matchAll(/<strong class="product-price">([^<]+)<\/strong>/g)].map(m=>Number(m[1].replace(/[^0-9]/g,'')));
     assert.deepEqual(cards,[42004,42003,42002,42001],path);
     assert.ok(page.includes('/product/lenovo-ideapad-'),path);
   } else assert.ok(page.includes('/product/lenovo-legion-5-'),path);
   for(const m of page.matchAll(/<script[^>]*type="application\/(?:ld\+)?json"[^>]*>(.*?)<\/script>/gs))JSON.parse(m[1]);
 }
 const legacy=await get('/laptop.html?id='+products[0].id+'&utm_source=test');
 assert.equal(legacy.status,301);
 const location=legacy.headers.get('location');
 assert.ok(location.endsWith('?utm_source=test'));
 const detail=await body(location.replace('/en/','/ar/'));
 assert.ok(detail.includes('منتجات قريبة في السعر')&&detail.includes('"mpn":"ABC1230"'));
 assert.equal((await get('/category.html?type=laptop&brand=Lenovo')).headers.get('location'),'/en/laptops?brand=Lenovo');
 assert.equal((await get('/ar/laptops/unknown')).status,404);
 assert.ok((await body('/en/laptops?search=xyz')).includes('noindex'));
 const map=await body('/sitemap.xml'),feed=await body('/merchant-feed.xml');
 assert.ok(map.includes('/ar/laptops/lenovo/legion')&&map.includes('<image:loc>'));
 assert.equal(feed.split('<item>').length-1,5);
 assert.ok(feed.includes('<g:mpn>ABC1230</g:mpn>')&&feed.includes('<g:google_product_category>328</g:google_product_category>'));
});