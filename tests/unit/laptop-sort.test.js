const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../../public/catalog-categories");
const seo = require("../../lib/seo");

const products = [
  { id: "cheap", type: "laptop", price: 15000 },
  { id: "gpu", type: "gpu", price: 50000 },
  { id: "unknown", type: "laptop", price: null },
  { id: "expensive", type: "laptop", price: "90000" },
  { id: "hdd", type: "hdd", price: 5000 },
  { id: "mid", type: "laptop", price: 35000 }
];
const ids = items => items.map(p => p.id);
test("default sorts laptop prices descending in place of existing laptop slots only", () => {
  assert.deepEqual(ids(catalog.sortLaptops(products)), ["expensive","gpu","mid","cheap","hdd","unknown"]);
  assert.deepEqual(ids(products), ["cheap","gpu","unknown","expensive","hdd","mid"]);
});
test("server filters retain pricing order and honor explicit ascending sort", () => {
  assert.deepEqual(ids(seo.filterCatalog(products, new URLSearchParams("type=laptop"))), ["expensive","mid","cheap","unknown"]);
  assert.deepEqual(ids(seo.filterCatalog(products, new URLSearchParams("type=laptop&sort=price-asc&minPrice=10000"))), ["cheap","mid","expensive"]);
  assert.deepEqual(ids(seo.filterCatalog(products, new URLSearchParams("type=components"))), ["gpu","hdd"]);
});
