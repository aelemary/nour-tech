const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../../public/catalog-categories");
const seo = require("../../lib/seo");

const products = [
  { id: "cheap", type: "laptop", price: 15000, rank: 3 },
  { id: "gpu", type: "gpu", price: 50000, rank: 1 },
  { id: "unknown", type: "laptop", price: null, rank: 0 },
  { id: "expensive", type: "laptop", price: "90000", rank: 4 },
  { id: "gone", type: "laptop", price: 9000, rank: 2, available: false },
  { id: "mid", type: "laptop", price: 35000, rank: 2 },
];
const ids = (items) => items.map((product) => product.id);

test("popular order follows rank, with unpriced then out-of-stock products last", () => {
  assert.deepEqual(ids(catalog.sortProducts(products)), ["gpu", "mid", "cheap", "expensive", "unknown", "gone"]);
  assert.equal(products[0].id, "cheap", "the inventory array is not reordered");
});
test("categories with the most products come first", () => {
  assert.deepEqual(catalog.typesBySize(products), ["laptop", "gpu"]);
});
test("price orders work across every category", () => {
  assert.deepEqual(ids(catalog.sortProducts(products, "price-asc")), ["cheap", "mid", "gpu", "expensive", "unknown", "gone"]);
  assert.deepEqual(ids(catalog.sortProducts(products, "price-desc")), ["expensive", "gpu", "mid", "cheap", "unknown", "gone"]);
  assert.deepEqual(ids(seo.filterCatalog(products, new URLSearchParams("type=laptop&sort=price-asc&minPrice=10000"))), ["cheap", "mid", "expensive"]);
});
