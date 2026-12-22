const { test } = require('node:test');
const assert = require('node:assert/strict');
const catalog = require('../../public/catalog-categories');
const seo = require('../../lib/seo');

const laptop = {
  id: 'laptop',
  type: 'laptop',
  title: 'ASUS ROG Strix G16 G614FM-RV169W',
  company: { name: 'ASUS' },
  cpu: 'AMD Ryzen 9 9955HX',
  gpu: 'NVIDIA® GeForce RTX™ 5060 Laptop GPU',
  ram: '16GB DDR5',
  specsRaw: { manual: { 'Part Number': 'G614FM-RV169W', 'Screen Size': '16 inch' } },
};
const gpu = {
  id: 'gpu', type: 'gpu', title: 'MSI GeForce RTX 5070 Ti', company: { name: 'MSI' },
  specsRaw: { manual: { 'Video Memory': '16 GB GDDR7' } },
};
const cards = [laptop, gpu].map(product => {
  const { specsRaw, ...card } = product;
  return { ...card, searchText: catalog.productSearchText(product) };
});

test('search matches reordered terms, formatting differences, synonyms and minor typos', () => {
  for (const query of ['5060 asus strix', 'RTX5060 16 gb', 'rog g614fm rv169w', 'notebok asus', 'asus لابتوب', '١٦ GB ASUS']) {
    assert.equal(catalog.matchesSearch(laptop, query), true, query);
    assert.equal(catalog.matchesSearch(cards[0], query), true, query);
  }
  for (const query of ['5070ti msi', 'RTX-5070 Ti', 'video card msi', 'كارت شاشة 5070', 'grapihcs card', 'GDDR7 16GB']) {
    assert.equal(catalog.matchesSearch(gpu, query), true, query);
    assert.equal(catalog.matchesSearch(cards[1], query), true, query);
  }
});

test('search requires every term and preserves exact model numbers and explicit facets', () => {
  for (const query of ['RTX 5080', 'RTX 507', 'ASUS 5070', 'unrelated term']) {
    assert.equal(cards.some(product => catalog.matchesSearch(product, query)), false, query);
  }
  assert.deepEqual(seo.filterCatalog(cards, new URLSearchParams('search=5070+MSI')).map(p => p.id), ['gpu']);
  assert.deepEqual(seo.filterCatalog(cards, new URLSearchParams('search=5070+MSI&type=laptop')), []);
  assert.deepEqual(seo.filterCatalog(cards, new URLSearchParams('search=5060+ASUS&brand=MSI')), []);
});
