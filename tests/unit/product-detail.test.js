const test = require("node:test");
const assert = require("node:assert/strict");
const detail = require("../../public/product-detail");
const shop = require("../../public/shop-config");

const gpu = { id: "gpu", type: "gpu", title: "ASUS Dual RTX 3050 6GB", price: 16500, images: [], specsRaw: { manual: {
  "Boost Clock": "1507 MHz", GPU: "NVIDIA GeForce RTX 3050", MPN: "90YV0", "Memory Bus": "96-bit", "Memory Type": "GDDR6", Model: "DUAL-RTX3050-O6G", "Video Memory": "6GB",
} } };

test("a graphics card shows its video memory, not its bus width, whatever order specs are saved in", () => {
  const specs = Object.fromEntries(detail.curatedSpecs(gpu));
  assert.equal(specs["Video Memory"], "6GB");
  assert.equal(specs["Memory Bus"], "96-bit");
  assert.equal(specs.Model, "DUAL-RTX3050-O6G");
  const { "Video Memory": removed, ...manual } = gpu.specsRaw.manual;
  assert.equal(Object.fromEntries(detail.curatedSpecs({ ...gpu, specsRaw: { manual } }))["Video Memory"], undefined);
});
test("descriptions that repeat the title or specs move out of the way", () => {
  const product = { title: "Lenovo Legion Pro 7i RTX 5090", description: "Lenovo Legion Pro 7i RTX 5090 Processor: Ultra 9 Graphics: RTX 5090 Memory: 64GB" };
  assert.equal(detail.describe(product).summary, "");
  assert.match(detail.describe(product).extra, /^Processor: Ultra 9/);
  assert.equal(detail.describe({ title: "A", description: "A quiet laptop for study." }).summary, "A quiet laptop for study.");
});
test("out-of-stock products cannot be bought from their page", () => {
  const html = detail.render({ ...gpu, available: false });
  assert.match(html, /Out of stock/);
  assert.doesNotMatch(html, /data-(?:add-cart|buy-now|bar-add)/);
  assert.match(detail.render(gpu), /data-buy-now="gpu"/);
});
test("delivery fees and phone numbers follow the published rules", () => {
  assert.equal(shop.governorates.length, 27);
  assert.deepEqual(["Cairo", "Giza", "Luxor", "", "Narnia"].map(shop.deliveryFee), [100, 100, 200, null, null]);
  for (const phone of ["01012345678", "+20 101 234 5678", "0020 1012345678", "٠١٠١٢٣٤٥٦٧٨"]) assert.equal(shop.egyptianMobile(phone), "01012345678");
  for (const phone of ["123", "0212345678", "01312345678", ""]) assert.equal(shop.egyptianMobile(phone), "");
});
