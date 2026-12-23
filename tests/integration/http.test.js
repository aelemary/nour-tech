const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { createHash, createHmac } = require('node:crypto');
const catalog = require('../../public/catalog-categories');
const { products } = require('../fixtures');
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://database.invalid';
process.env.SUPABASE_SERVICE_KEY = 'test-only';
process.env.SESSION_SECRET = 'test-only';
const analyticsEvents=[];
const realFetch = global.fetch;
let rows = products;
let failed = false;
let orderRows = [];
let allowCatalogRemoval = false;
let componentToCreate;
const offsets = [];
const recordedVisitors = new Map();
const viewRequests = [];
let databaseCalls = 0;
let accounts = [];
// Only the server's database transport is replaced; requests exercise real HTTP routes.
global.fetch = async (url, options) => {
  databaseCalls++;
  if (!String(url).startsWith('https://database.invalid/')) throw new Error('Unexpected external request');
  const request = new URL(url);
  const params = request.searchParams;
  if(request.pathname==='/rest/v1/rpc/nt_store_report')return Response.json(JSON.parse(options.body));
  if(request.pathname==='/rest/v1/rpc/nt_store_record'){
    analyticsEvents.push(JSON.parse(options.body));
    return new Response(null,{status:204});
  }
  if (request.pathname === '/rest/v1/users') {
    const matches = accounts.filter(user => ['id', 'username', 'hashed_password'].every(key => !params.has(key) || params.get(key) === 'eq.' + user[key]));
    if (options.method === 'GET') return Response.json(matches);
    const body = JSON.parse(options.body);
    if (options.method === 'PATCH') { matches.forEach(user => Object.assign(user, body)); return new Response(null, { status: 204 }); }
    accounts.push({ id: 'account-' + accounts.length, ...body });
    return Response.json([accounts.at(-1)], { status: 201 });
  }
  if (request.pathname === '/rest/v1/nt_preview_reviews') return Response.json([]);
  if (request.pathname === '/rest/v1/rpc/record_product_view') {
    assert.equal(options.method, 'POST');
    const { p_product_id: id, p_visitor_hash: hash } = JSON.parse(options.body);
    viewRequests.push({ id, hash });
    if (!rows.some(product => product.id === id)) return Response.json(null);
    const visitors = recordedVisitors.get(id) || new Set();
    if (hash !== null) {
      assert.match(hash, /^[a-f0-9]{64}$/);
      visitors.add(hash);
      recordedVisitors.set(id, visitors);
    }
    return Response.json(visitors.size);
  }
  if (options.method === 'DELETE') {
    assert.ok(allowCatalogRemoval);
    assert.equal(request.pathname, '/rest/v1/products');
    assert.equal(options.headers.Prefer, 'return=representation');
    const id = params.get('id')?.slice(3);
    const deleted = rows.find(product => product.id === id && (!params.has('type') || params.get('type') === `eq.${product.type}`));
    if (!deleted) return Response.json([]);
    rows = rows.filter(product => product !== deleted);
    for (const order of orderRows) {
      for (const item of order.order_items) {
        if (item.product_id === id) item.product_id = null;
      }
    }
    return Response.json([{ id }]);
  }
  if (options.method === 'POST' && request.pathname === '/rest/v1/products') {
    assert.ok(componentToCreate);
    const listing = JSON.parse(options.body);
    assert.equal(listing.type, componentToCreate.type);
    const record = { ...listing, id: componentToCreate.id, brands: products[0].brands };
    rows = [...rows, record];
    return Response.json([record], { status: 201 });
  }
  assert.equal(options.method, 'GET', 'database writes must use the explicit in-memory fixture');
  if (failed) return new Response('Fixture database unavailable', { status: 503 });
  if (request.pathname === '/rest/v1/orders') return Response.json(orderRows);
  if (request.pathname === '/rest/v1/brands') return Response.json([products[0].brands]);
  let selected = rows;
  if (params.has('id')) selected = selected.filter(p => params.get('id').includes(p.id));
  if (params.has('type')) selected = selected.filter(p => `eq.${p.type}` === params.get('type'));
  const offset = Number(params.get('offset') || 0);
  offsets.push(offset);
  const page = selected.slice(offset, offset + Number(params.get('limit') || 500));
  const withViews = params.get('select')?.includes('product_view_totals');
  return Response.json(withViews ? page.map(product => ({
    ...product, product_view_totals: recordedVisitors.has(product.id)
      ? { view_count: recordedVisitors.get(product.id).size }
      : null,
  })) : page);
};
const server = require('../../server');
let origin;
before(async () => { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); origin = `http://127.0.0.1:${server.address().port}`; });
after(async () => { await new Promise(resolve => server.close(resolve)); global.fetch = realFetch; });
const get = (path, options) => realFetch(origin + path, options);

function sessionHeaders(role, exp = Math.floor(Date.now() / 1000) + 60) {
  const header = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url');
  const payload = Buffer.from(JSON.stringify({
    sub: 'test-' + role, username: 'fixture', role, exp,
  })).toString('base64url');
  const signature = createHmac('sha256', 'test-only').update(`${header}.${payload}`).digest('base64url');
  return { cookie: `sessionId=${header}.${payload}.${signature}` };
}

const adminHeaders = () => sessionHeaders('admin');

async function assertDenied(method, path, headers, status, error) {
  const beforeCalls = databaseCalls;
  const response = await get('/api/' + path, { method, headers, redirect: 'manual' });
  assert.equal(response.status, status);
  assert.deepEqual(await response.json(), { error });
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
  assert.equal(databaseCalls, beforeCalls, 'denied request reached database transport');
}

const productId = products[0].id;
for (const [method, path] of [
  ['GET', 'products?view=admin'], ['POST', 'products'],
  ['PATCH', 'products/' + productId], ['DELETE', 'products/' + productId],
  ['GET', 'laptops?view=admin'], ['POST', 'laptops'],
  ['PATCH', 'laptops/' + productId], ['DELETE', 'laptops/' + productId],
  ['POST', 'companies'], ['DELETE', 'companies/fixture'],
  ['GET', 'reviews/pending'], ['PATCH', 'reviews/' + productId],
  ['PATCH', 'orders/fixture'], ['GET', 'users'], ['DELETE', 'users/fixture'],
  ['PUT', 'contact'], ['POST', 'uploads'], ['POST', 'users/fixture/reset-link'],
]) {
  test(method + ' ' + path + ' requires a session', async () => {
    await assertDenied(method, path, {}, 401, 'Unauthorized');
  });
  test(method + ' ' + path + ' rejects regular customers', async () => {
    await assertDenied(method, path, sessionHeaders('user'), 403, 'Forbidden');
  });
}

test('anonymous visitors cannot read order history', async () => {
  await assertDenied('GET', 'orders', {}, 401, 'Unauthorized');
});
test('anonymous visitors cannot submit reviews', async () => {
  await assertDenied('POST', 'reviews/' + productId, {}, 401, 'Unauthorized');
});
test('expired admin sessions are rejected', async () => {
  await assertDenied('GET', 'users', sessionHeaders('admin', 1), 401, 'Unauthorized');
});
test('invalid session signatures are rejected', async () => {
  const { cookie } = adminHeaders();
  await assertDenied('GET', 'users', { cookie: cookie + 'x' }, 401, 'Unauthorized');
});
test('cross-origin review updates are rejected even for admins', async () => {
  await assertDenied('PATCH', 'reviews/' + productId, {
    ...adminHeaders(), origin: 'https://other.invalid',
  }, 403, 'Invalid origin');
});

test('calculated views stay consistent across public surfaces and repeat visits', async () => {
  const id = products[0].id;
  const endpoint = `/api/product-views/${id}`;
  const hash = createHash('sha256').update(id).digest();
  const startingViews = 1000 + hash.readUInt32BE(0) % 4001;
  const assertMetric = async (response, actualViews) => {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { mode: 'boosted', value: startingViews + 7 * actualViews });
  };
  try {
    const pristine = await (await get(`/api/products?view=card&ids=${id}`)).json();
    assert.equal(pristine[0].views, startingViews);
    assert.equal(viewRequests.length, 0);

    const first = await get(endpoint, { method: 'POST' });
    const cookie = first.headers.get('set-cookie');
    assert.match(cookie, /^nourProductViewer=[a-f0-9-]+; Path=\/api\/product-views;/);
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    await assertMetric(first, 1);

    const returning = await get(endpoint, {
      method: 'POST', headers: { cookie: cookie.split(';')[0], 'sec-fetch-site': 'same-origin' },
    });
    assert.equal(returning.headers.get('set-cookie'), null);
    await assertMetric(returning, 1);
    assert.equal(viewRequests[0].hash, viewRequests[1].hash);
    await assertMetric(await get(endpoint, { method: 'POST' }), 2);
    await assertMetric(await get(endpoint, { method: 'POST', headers: adminHeaders() }), 2);
    assert.equal(viewRequests.at(-1).hash, null);

    const displayed = (startingViews + 14).toLocaleString('en-EG');
    for (const path of ['/', '/category.html?type=laptop', `/laptop.html?id=${id}`]) {
      const html = await (await get(path)).text();
      assert.ok(html.includes(`>Views · ${displayed}<`));
      assert.ok(!html.includes('"actualViews"'));
      if (path.startsWith('/laptop.html')) {
        assert.match(html, /<meta name="description" content="[^"]+ EGP/);
        assert.doesNotMatch(html, /<meta name="description" content="[^"]*Views ·/);
      }
    }
    const cards = await (await get(`/api/products?view=card&ids=${id}`)).json();
    assert.equal(cards[0].views, startingViews + 14);
    assert.ok(!Object.hasOwn(cards[0], 'actualViews'));

    const crossSite = await get(endpoint, { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } });
    assert.equal(crossSite.status, 403);
    assert.equal(viewRequests.length, 4);
    assert.equal((await get('/api/product-views/invalid', { method: 'POST' })).status, 404);
    assert.equal((await get('/api/product-views/44444444-4444-4444-8444-444444444444', { method: 'POST' })).status, 404);

    const publicCatalog = await (await get('/api/products')).json();
    assert.ok(publicCatalog.every(product => !Object.hasOwn(product, 'actualViews')));
    assert.equal((await get('/api/products?view=admin')).status, 401);
    const adminCatalog = await (await get('/api/products?view=admin', { headers: adminHeaders() })).json();
    assert.equal(adminCatalog.find(product => product.id === id).actualViews, 2);
    assert.equal(adminCatalog.find(product => product.id === products[1].id).actualViews, 0);
  } finally {
    recordedVisitors.clear();
    viewRequests.length = 0;
  }
});

test('home and category expose product names and links without JavaScript', async () => {
  for (const path of ['/', '/category.html?type=laptop']) {
    const response = await get(path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<h3 class="product-title"><a href="\/en\/product\/studio-16-/);
    assert.match(html, />Studio 16<\/a><\/h3>/);
    assert.match(html, />Intel Core i7 · 16 GB · 1 TB SSD<\/p>/);
    assert.match(html, /Test Laptop &amp; Studio/);
  }
});

test('admin can publish storage and RAM to the catalog, detail pages, and merchant feed', async () => {
  const listings = [
    { id: '55555555-5555-4555-8555-555555555555', type: 'hdd', title: 'Fixture external HDD', specs: 'Capacity: 4 TB, Interface: USB 3.2' },
    { id: '66666666-6666-4666-8666-666666666666', type: 'storage', title: 'Fixture SSD', specs: 'Capacity: 1 TB, Interface: NVMe PCIe 4.0' },
    { id: '77777777-7777-4777-8777-777777777777', type: 'ram', title: 'Fixture RAM kit', specs: 'Capacity: 32 GB, Memory Type: DDR5, Speed: 6000 MT/s' },
  ];
  try {
    for (const listing of listings) {
      componentToCreate = listing;
      const response = await get('/api/products', {
        method: 'POST',
        headers: { ...adminHeaders(), 'content-type': 'application/json' },
        body: JSON.stringify({ category: listing.type, companyId: products[0].brands.id,
          title: listing.title, price: 2500, images: ['/data/fixture.webp'], manualSpecs: listing.specs }),
      });
      assert.equal(response.status, 201);
      assert.equal((await response.json()).type, listing.type);
      const category = await (await get(`${catalog.url(listing.type)}`)).text();
      const grid = category.split('id="category-results"')[1].split('id="category-empty"')[0];
      assert.ok(grid.includes(listing.title));
      assert.ok(!grid.includes('Test Laptop'));
      assert.ok(category.includes(`href="${catalog.url(listing.type)}" aria-current="page"`));
      const detail = await (await get(`/laptop.html?id=${listing.id}`)).text();
      assert.ok(detail.includes(`href="${catalog.url(listing.type)}"`));
      assert.match(detail, /<dt>Capacity<\/dt><dd dir="auto">/);
    }
    const sitemap = await (await get('/sitemap.xml')).text();
    const feed = await (await get('/merchant-feed.xml')).text();
    for (const listing of listings) {
      assert.ok(sitemap.includes(`${catalog.url(listing.type)}</loc>`));
      assert.ok(feed.includes(`<g:id>${listing.id}</g:id>`));
    }
    assert.match(feed, /Memory Type: DDR5/);
  } finally {
    componentToCreate = undefined;
    rows = products;
  }
});
test('category facets filter initial HTML and are noindex with a clean canonical', async () => {
  const html = await (await get('/category.html?type=gpu&minPrice=10000&search=graphics')).text();
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.match(html, /rel="canonical" href="https:\/\/nourtecheg.com\/en\/graphics-cards"/);
  const body = html.split('<div id="category-results"')[1].split('<div id="category-empty"')[0];
  assert.match(body, /Test Graphics Card/);
  assert.ok(!body.includes('Test Laptop'));
});
test('keyword search agrees across API, initial HTML and the browser card index', async () => {
  for (const query of ['studio intel 16gb', 'notebok studio', 'لاب توب intel', 'graphics card gpu']) {
    const expected = query.includes('graphics') ? products[1].id : products[0].id;
    const params = new URLSearchParams({ search: query });
    const api = await (await get('/api/products?' + params)).json();
    assert.deepEqual(api.map(p => p.id), [expected], query);
    const html = await (await get('/en/catalog?' + params)).text();
    const results = html.split('<div id="category-results"')[1].split('<div id="category-empty"')[0];
    assert.ok(results.includes(expected), query);
    const data = JSON.parse(html.match(/id="catalog-data" type="application\/json">([\s\S]*?)<\/script>/)[1]);
    assert.deepEqual(data.filter(p => catalog.matchesSearch(p, query)).map(p => p.id), [expected], query);
  }
});
test('empty or invalid facets do not noindex a public category', async () => {
  const response = await get('/category.html?type=laptop&brand=&search=%20&minPrice=no-price');
  assert.equal(response.headers.get('x-robots-tag'), null);
  const html = await response.text();
  assert.match(html, /name="robots" content="index, follow/);
  assert.match(html, /Test Laptop &amp; Studio/);
});
test('product HTML, canonical, schema and EGP price agree', async () => {
  const response = await get(`/laptop.html?id=${products[0].id}&tracking=example`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<h1 class="detail-title">Test Laptop &amp; Studio<\/h1>/);
  assert.ok(!html.includes('Back to Inventory'));
  assert.match(html, /<strong>Test Laptop &amp; Studio<\/strong>/);
  assert.match(html, /detail-price">EGP[^<]*35,000<\/p>/);
  assert.match(html, /Cash on delivery or InstaPay/);
  const data = JSON.parse(html.match(/id="product-structured-data" type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(data['@graph'][0].offers.price, 35000);
  assert.equal(data['@graph'][1]['@type'], 'BreadcrumbList');
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.ok(!html.includes('tracking=example'));
});
test('price-on-request products stay indexable without an invalid rich-result Product node', async () => {
  const response = await get(`/laptop.html?id=${products[2].id}`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-robots-tag'), null);
  const html = await response.text();
  assert.match(html, /name="robots" content="index, follow/);
  assert.match(html, /Contact for price/);
  const data = JSON.parse(html.match(/id="product-structured-data" type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(data['@graph'].map(item => item['@type']), ['BreadcrumbList']);
});
test('missing and invalid products return real 404s', async () => {
  for (const id of ['', 'invalid', '44444444-4444-4444-8444-444444444444']) assert.equal((await get(`/laptop.html?id=${id}`)).status, 404);
});
test('admin product removal updates the catalog and retains historical order line details', async () => {
  const [{ id, title, price }, gpu] = products;
  const path = `/api/products/${id}`;
  const headers = adminHeaders();
  orderRows = [{
    id: 'fixture-order', status: 'confirmed',
    order_items: [{ product_id: id, product_title: title, quantity: 2, unit_price: price }],
  }];
  allowCatalogRemoval = true;
  try {
    assert.equal((await get(path, { method: 'DELETE' })).status, 401);
    assert.equal((await get(`/api/laptops/${gpu.id}`, { method: 'DELETE', headers })).status, 404);
    assert.equal((await get(path, { method: 'DELETE', headers })).status, 200);
    assert.equal((await get(path, { method: 'DELETE', headers })).status, 404);
    assert.equal((await get(`/laptop.html?id=${id}`)).status, 404);
    const [order] = await (await get('/api/orders', { headers })).json();
    assert.deepEqual(order.items, [{ productId: null, productTitle: title, quantity: 2, unitPrice: price, product: null }]);
  } finally {
    rows = products;
    orderRows = [];
    allowCatalogRemoval = false;
  }
});
test('sitemap paginates beyond the database row limit without fabricated modification dates', async () => {
  rows = Array.from({ length: 1001 }, (_, i) => ({ ...products[0], id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}` }));
  offsets.length = 0;
  try {
    const response = await get('/sitemap.xml'); const xml = await response.text();
    assert.equal(response.status, 200);
    assert.equal((xml.match(/<loc>https:\/\/nourtecheg\.com\/en\/product\//g) || []).length, 1001);
    assert.deepEqual(offsets, [0, 500, 1000]);
    assert.ok(!xml.includes('<lastmod>'));
  } finally { rows = products; }
});
test('merchant feed includes distinct additional photos and skips unpriced or photo-less offers', async () => {
  const noPhotoId = '44444444-4444-4444-8444-444444444444';
  rows = [...products, { ...products[0], id: noPhotoId, images: ['/data/nourtechsmall.png'] }];
  try {
    const response = await get('/merchant-feed.xml'); const xml = await response.text();
    assert.match(response.headers.get('content-type'), /application\/xml/);
    assert.match(xml, /35000.00 EGP/);
    assert.ok(!xml.includes(products[2].id));
    assert.ok(!xml.includes(noPhotoId));
    assert.ok(!xml.includes('<g:mpn>'));
    assert.match(xml, /Test Laptop &amp; Studio/);
    assert.match(xml, /<g:image_link>https:\/\/nourtecheg.com\/hero-laptop-studio.webp<\/g:image_link>/);
    assert.deepEqual([...xml.matchAll(/<g:additional_image_link>(.*?)<\/g:additional_image_link>/g)].map(match => match[1]),
      ['https://nourtecheg.com/hero-hardware-studio.webp']);
  } finally { rows = products; }
});
test('crawler resources have text MIME types, public access, and private page noindex headers', async () => {
  const robots = await get('/robots.txt');
  assert.match(robots.headers.get('content-type'), /text\/plain/);
  assert.match(await robots.text(), /Sitemap: https:\/\/nourtecheg.com\/sitemap.xml/);
  assert.match((await get('/llms.txt')).headers.get('content-type'), /text\/plain/);
  for (const path of ['/cart.html', '/checkout.html', '/admin.html', '/account.html', '/login.html', '/signup.html']) {
    assert.match((await get(path)).headers.get('x-robots-tag'), /noindex/);
  }
});
test('legacy home redirects preserve query parameters', async () => {
  const response = await get('/index.html?search=laptop', { redirect: 'manual' });
  assert.equal(response.status, 301);
  assert.equal(response.headers.get('location'), '/?search=laptop');
});
test('database outages return retryable 503s rather than indexable empty catalogs', async () => {
  failed = true;
  try {
    for (const path of ['/', '/category.html', `/laptop.html?id=${products[0].id}`, '/sitemap.xml', '/merchant-feed.xml']) {
      const response = await get(path);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('retry-after'), '60');
    }
  } finally { failed = false; }
});

test('analytics stays private and rejects fabricated checkout completions',async()=>{
  const path='/api/analytics';
  assert.equal((await get(path)).status,401);
  const report=await get(path+'?days=7',{headers:adminHeaders()});
  assert.equal(report.status,200);
  assert.match(report.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await report.json(),{days:7});
  const visitor='5c585688-88c2-41e6-b65a-4621fa84eaa7';
  const send=(kind,fields={},headers={})=>get(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({visitor,kind,...fields})});
  assert.equal((await send('ordered')).status,400);
  assert.equal((await send('visit',{},adminHeaders())).status,204);
  assert.equal((await send('view',{product:products[0].id},{origin:'https://other.invalid'})).status,403);
  await send('search',{term:'name@example.org',matches:0});
  assert.equal(analyticsEvents.length,0);
  assert.equal((await send('search',{term:' RTX   5070 ',matches:0})).status,204);
  assert.equal(analyticsEvents[0].q,'rtx 5070');
  assert.equal(analyticsEvents[0].n,0);
  assert.match(analyticsEvents[0].v,/^[a-f0-9]{64}$/);
  assert.equal((await send('view',{product:products[0].id})).status,204);
  assert.equal(analyticsEvents[1].p,products[0].id);
});

test('orders need a real governorate, payment method, Egyptian mobile and stock',async()=>{
  const order={items:[{productId:products[0].id}],customerName:'Fixture',phone:'01012345678',address:'Street 1',governorate:'Cairo',paymentMethod:'cod'};
  const send=async changes=>{
    const response=await get('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...order,...changes})});
    return [response.status,(await response.json()).error];
  };
  assert.deepEqual(await send({governorate:'Elsewhere'}),[400,'Choose your governorate']);
  assert.deepEqual(await send({paymentMethod:'card'}),[400,'Choose how you want to pay']);
  assert.equal((await send({phone:'123'}))[0],400);
  assert.equal((await send({email:'not-an-email'}))[0],400);
  rows=products.map(p=>p.id===products[0].id?{...p,specs_raw:{...p.specs_raw,manual:{Availability:'Out of stock'}}}:p);
  try{
    const [status,error]=await send({});
    assert.equal(status,409);
    assert.match(error,/out of stock/);
    const html=await (await get('/laptop.html?id='+products[0].id)).text();
    assert.ok(!html.includes('data-buy-now'));
    assert.match(html,/schema.org\/OutOfStock/);
  }finally{rows=products}
});
test('header suggestions search the whole catalog',async()=>{
  const {items}=await (await get('/api/suggest?q=graphics')).json();
  assert.deepEqual(items.map(item=>item.title),['GPU 16']);
  assert.match(items[0].url,/^\/en\/product\//);
  assert.deepEqual(await (await get('/api/suggest?q=g')).json(),{total:0,items:[]});
});
test('a password reset link cannot be forged or used as a session',async()=>{
  const send=body=>get('/api/auth/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const body=Buffer.from(JSON.stringify({sub:'user',stamp:'x',exp:Date.now()/1000+60})).toString('base64url');
  for(const token of ['',body,body+'.wrong',body+'.'+createHmac('sha256','test-only').update(body).digest('base64url')])
    assert.equal((await send({token,password:'long enough'})).status,400);
});
test('every page gets the shared header and footer',async()=>{
  for(const path of ['/','/ar','/en/laptops','/cart.html','/checkout.html','/contact.html','/shipping-returns.html','/login.html','/signup.html','/forgot-password.html','/reset-password.html','/account.html']){
    const html=await (await get(path)).text();
    assert.equal(html.split('id="header-search"').length,2,path);
    assert.equal(html.split('class="store-footer"').length,2,path);
    assert.ok(!html.includes('<!-- site-')&&!html.includes('<!-- home-'),path);
  }
});

test('passwords are salted, and older accounts are upgraded when they sign in',async()=>{
  const send=async(action,body)=>(await get('/api/auth/'+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status;
  const legacy=createHash('sha256').update('old password').digest('hex');
  accounts=[{id:'old',username:'olduser',hashed_password:legacy,admin:false}];
  try{
    assert.equal(await send('login',{username:'olduser',password:'wrong'}),401);
    assert.equal(accounts[0].hashed_password,legacy);
    assert.equal(await send('login',{username:'OldUser',password:legacy}),401);
    assert.equal(await send('login',{username:'OldUser',password:'old password'}),200);
    const upgraded=accounts[0].hashed_password;
    assert.match(upgraded,/^s1\$[\w-]{59}$/);
    assert.equal(await send('login',{username:'olduser',password:'old password'}),200);
    assert.equal(accounts[0].hashed_password,upgraded);
    assert.equal(await send('login',{username:'olduser',password:'wrong'}),401);
    assert.equal(await send('login',{username:'nobody',password:'old password'}),401);
    for(const username of ['01012345678','fixture@example.com'])assert.equal(await send('signup',{username,password:'same password'}),201);
    assert.notEqual(accounts[1].hashed_password,accounts[2].hashed_password);
    assert.equal(await send('login',{username:'+20 1012345678',password:'same password'}),200);
  }finally{accounts=[]}
});
