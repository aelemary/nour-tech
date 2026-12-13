const test = require("node:test");
const assert = require("node:assert/strict");
const { totalCapacity, specFacets } = require("../../public/catalog-categories");
const { catalogCardText } = require("../../lib/catalog-card");

test("RAM totals use installed modules rather than first module", () => {
  for (const [value, expected] of [
    ["2x 32GB CSODIMM DDR5-6400", "64GB"],
    ["2x 16GB SO-DIMM DDR5-5600", "32GB"],
    ["2x 8GB SODIMM DDR5-4800", "16GB"],
    ["16GB DDR5 (8GB x 2)", "16GB"],
    ["32GB DDR5 (2×16GB)", "32GB"],
    ["2× 16 GB DDR5", "32GB"],
    ["8GB RAM (Max 64GB)", "8GB"],
  ]) {
    assert.equal(totalCapacity(value, true), expected);
    assert.equal(specFacets({type:"laptop", ram:value}).memory, expected);
  }
});

test("storage accepts supplier shorthand and card RAM is total", () => {
  for (const storage of ["1T Nvme GEN 4", "1TB SSD", "1 TB, M.2, PCIe NVMe SSD"]) {
    const result = catalogCardText({type:"laptop",title:"Lenovo Legion",cpu:"Intel Core i7-14700HX",gpu:"RTX 5060",ram:"2x 16GB DDR5",storage});
    assert.match(result.cardSpecs,/32 GB/);
    assert.match(result.cardSpecs,/1 TB SSD/);
    assert.doesNotMatch(result.cardSpecs,/16 GB/);
  }
  assert.equal(totalCapacity("4T Nvme GEN 4"), "4TB");
  assert.equal(totalCapacity("2x 1TB SSD"), "2TB");
});
