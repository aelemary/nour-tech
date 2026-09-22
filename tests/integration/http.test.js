const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { products } = require('../fixtures');
process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://database.invalid';
process.env.SUPABASE_SERVICE_KEY = 'test-only';
process.env.SESSION_SECRET = 'test-only';
const realFetch = global.fetch;
let rows = products;
let failed = false;
const offsets = [];
// Only the server's database transport is replaced; requests exercise real HTTP routes.
global.fetch = async (url, options) => {
  if (!String(url).startsWith('https://database.invalid/')) throw new Error('Unexpected external request');
  assert.equal(options.method, 'GET', 'integration tests must never mutate data');
  if (failed) return new Response('Fixture database unavailable', { status: 503 });
  const params = new URL(url).searchParams;
  let selected = rows;
  if (params.has('id')) selected = selected.filter(p => params.get('id').includes(p.id));
  if (params.has('type')) selected = selected.filter(p => `eq.${p.type}` === params.get('type'));
  const offset = Number(params.get('offset') || 0);
  offsets.push(offset);
  return Response.json(selected.slice(offset, offset + Number(params.get('limit') || 500)));
};
const server = require('../../server');
let origin;
before(async () => { await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); origin = `http://127.0.0.1:${server.address().port}`; });
after(async () => { await new Promise(resolve => server.close(resolve)); global.fetch = realFetch; });
const get = (path, options) => realFetch(origin + path, options);

test('home and category expose product names and links without JavaScript', async () => {
  for (const path of ['/', '/category.html?type=laptop']) {
    const response = await get(path);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /<h3 class="product-title"><a href="https:\/\/nourtecheg.com\/laptop.html/);
    assert.match(html, /Test Laptop &amp; Studio/);
    assert.match(html, /id="catalog-data"/);
  }
});
test('category facets filter initial HTML and are noindex with a clean canonical', async () => {
  const html = await (await get('/category.html?type=gpu&minPrice=10000&search=graphics')).text();
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.match(html, /rel="canonical" href="https:\/\/nourtecheg.com\/category.html\?type=gpu"/);
  const body = html.split('<div id="category-results"')[1].split('<div id="category-empty"')[0];
  assert.match(body, /Test Graphics Card/);
  assert.ok(!body.includes('Test Laptop'));
});
test('product HTML, canonical, schema and EGP price agree', async () => {
  const response = await get(`/laptop.html?id=${products[0].id}&tracking=example`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<h1 class="detail-title">Test Laptop &amp; Studio<\/h1>/);
  const data = JSON.parse(html.match(/id="product-structured-data" type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(data['@graph'][0].offers.price, 35000);
  assert.equal(data['@graph'][1]['@type'], 'BreadcrumbList');
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.ok(!html.includes('tracking=example'));
});
test('missing and invalid products return real 404s', async () => {
  for (const id of ['', 'invalid', '44444444-4444-4444-8444-444444444444']) assert.equal((await get(`/laptop.html?id=${id}`)).status, 404);
});
test('sitemap paginates beyond the database row limit without fabricated modification dates', async () => {
  rows = Array.from({ length: 1001 }, (_, i) => ({ ...products[0], id: `11111111-1111-4111-8111-${String(i).padStart(12, '0')}` }));
  offsets.length = 0;
  try {
    const response = await get('/sitemap.xml'); const xml = await response.text();
    assert.equal(response.status, 200);
    assert.equal((xml.match(/<loc>/g) || []).length, 1007);
    assert.deepEqual(offsets, [0, 500, 1000]);
    assert.ok(!xml.includes('<lastmod>'));
  } finally { rows = products; }
});
test('merchant feed skips unknown prices and does not invent manufacturer identifiers', async () => {
  const response = await get('/merchant-feed.xml'); const xml = await response.text();
  assert.match(response.headers.get('content-type'), /application\/xml/);
  assert.match(xml, /35000.00 EGP/);
  assert.ok(!xml.includes(products[2].id));
  assert.ok(!xml.includes('<g:mpn>'));
  assert.match(xml, /Test Laptop &amp; Studio/);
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
