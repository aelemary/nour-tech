const { test } = require('node:test');
const assert = require('node:assert/strict');
const seo = require('../../lib/seo');
const { catalogCardText } = require('../../lib/catalog-card');
const product = { id: 'test', title: 'Laptop </script><script>alert(1)</script>', price: 20000, type: 'laptop', images: ['/photo.webp'], company: { name: 'Example' }, cpu: 'Intel i7' };

test('embedded catalog JSON cannot terminate its script and round-trips', () => {
  const json = seo.serializeJson(product);
  assert.ok(!json.includes('</script>'));
  assert.deepEqual(JSON.parse(json), product);
  assert.equal((seo.bootstrap('<body></body>', product).match(/<script/g) || []).length, 1);
});
test('metadata replaces multiline and existing canonical tags without duplicate signals', () => {
  const html = seo.injectSeoHead('<head><title>Old</title><meta\n name="description"\n content="Old" /><link rel="canonical" href="wrong" /><meta property="og:url" content="wrong" /></head>', {
    title: 'A & B', description: 'Text "quoted"', canonical: 'https://nourtecheg.com/a', image: '/image.webp',
  });
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.equal((html.match(/name="description"/g) || []).length, 1);
  assert.match(html, /A &amp; B/);
  assert.match(html, /Text &quot;quoted&quot;/);
  assert.ok(!html.includes('wrong'));
});
test('unsafe image protocols and malformed URLs fall back to the logo', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,hi', 'https://[invalid']) assert.match(seo.imageUrl(value), /nourtechsmall.png$/);
  assert.equal(seo.imageUrl('/image.webp'), 'https://nourtecheg.com/image.webp');
});
test('offers exclude unknown, invalid and nonpositive prices and never invent a brand', () => {
  for (const price of [null, undefined, '', ' ', NaN, Infinity, -2, 0]) {
    assert.equal(seo.productSchema({ ...product, price }), null);
    assert.equal(seo.priceLabel(price), 'Contact for price');
  }
  const data = seo.productSchema({ ...product, company: null });
  assert.equal(data.brand, undefined);
  assert.equal(data.offers.priceCurrency, 'EGP');
  assert.equal(data.offers.price, 20000);
});
test('product image URLs exclude placeholders and unsafe URLs and preserve gallery order', () => {
  const listing = { ...product, images: ['/data/nourtechsmall.png', '/front.webp', '/front.webp#view', 'javascript:bad', '/ports.webp'] };
  assert.deepEqual(seo.productSchema(listing).image, [
    'https://nourtecheg.com/front.webp', 'https://nourtecheg.com/ports.webp',
  ]);
});
test('laptop feed descriptions add available specs without repeating the existing description', () => {
  const listing = { ...product, description: 'Studio laptop with  intel i7.', gpu: 'RTX 5060', ram: '16 GB', storage: '1 TB SSD' };
  assert.equal(seo.productFeedDescription(listing), 'Studio laptop with intel i7.\nGraphics: RTX 5060\nMemory: 16 GB\nStorage: 1 TB SSD');
  assert.equal(seo.productFeedDescription({ ...listing, type: 'gpu' }), 'Studio laptop with intel i7.');
  assert.equal(seo.productFeedDescription({ ...listing, description: '💻'.repeat(5001) }), '💻'.repeat(5000));
});
test('server cards contain real links and escaped text', () => {
  const html = seo.renderCards([product]);
  assert.ok(html.includes('href="/en/product/laptop-script-script-alert-1-script-test"'));
  assert.ok(!html.includes('<script>'));
  assert.match(html, /&lt;script&gt;/);
});
test('catalog cards shorten laptop listings and retain the model and comparable specs', () => {
  const listing = {
    type: 'laptop',
    title: 'ASUS ROG Strix G16 G614FM-RV169W R9 9955HX 16GB DDR5 1TB SSD RTX 5060 8GB',
    cpu: 'AMD Ryzen™ 9 9955HX (16C/32T, up to 5.4GHz)',
    gpu: 'NVIDIA® GeForce RTX™ 5060 Laptop GPU (8GB GDDR7)',
    ram: '16GB DDR5-5600 SO-DIMM',
    storage: '1TB PCIe 4.0 NVMe SSD',
  };
  assert.deepEqual(catalogCardText(listing), {
    cardTitle: 'ASUS ROG Strix G16 G614FM-RV169W',
    cardSpecs: 'Ryzen 9 9955HX · RTX 5060 · 16 GB · 1 TB SSD',
  });
  assert.equal(catalogCardText({ ...listing, shortName: 'Nour’s Strix G16' }).cardTitle, 'Nour’s Strix G16');
  assert.match(catalogCardText({ type: 'laptop', title: listing.title }).cardSpecs, /R9 9955HX · RTX 5060 · 16 GB/);
});
test('server filtering combines text, category, brand and price and rejects unknown prices', () => {
  const list = [product, { ...product, id: 'unknown', price: null }, { ...product, id: 'gpu', type: 'gpu' }];
  assert.deepEqual(seo.filterCatalog(list, new URLSearchParams('type=laptop&search=intel&brand=Example&minPrice=10000&maxPrice=25000')).map(p => p.id), ['test']);
  assert.equal(seo.filterCatalog(list, new URLSearchParams('search=missing')).length, 0);
});
test('literal replacement tokens in product content are preserved in metadata and bootstrap data', () => {
  const value = '$& $` $\' $$';
  const html = seo.bootstrap('<body></body>', { title: value });
  assert.deepEqual(JSON.parse(html.match(/type="application\/json">(.*?)<\/script>/s)[1]), { title: value });
  const head = seo.injectSeoHead('<head></head>', { title: value, description: value, canonical: 'https://nourtecheg.com/' });
  assert.equal((head.match(/<\/head>/g) || []).length, 1);
});
