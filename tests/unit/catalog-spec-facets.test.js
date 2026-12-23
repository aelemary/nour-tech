const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../../public/catalog-categories");
const {catalogCardText} = require("../../lib/catalog-card");

test("monitor facets and cards use stored panel and refresh rate", () => {
  const product = {type:"monitor", title:"Dell SE2425HG", specsRaw:{manual:{"Screen Size":"23.8 inches","Resolution":"1920 x 1080 (Full HD)","Panel Type":"Fast IPS","Refresh Rate":"200 Hz"}}};
  const facets = catalog.specFacets(product);
  assert.deepEqual(facets,{size:'23.8"',resolution:"1920 × 1080",panel:"IPS",refresh:"200Hz"});
  assert.match(catalogCardText(product).cardSpecs,/200 Hz/);
  assert.equal(catalog.matchesSpecFacets({...product,facets},["panel:VA","panel:IPS","refresh:200Hz"]),true);
  assert.equal(catalog.matchesSpecFacets({...product,facets},["panel:IPS","refresh:100Hz"]),false);
});

test("storage filters distinguish external USB from internal SATA/NVMe", () => {
  const external={type:"storage",title:"Portable SSD",specsRaw:{manual:{Capacity:"2 TB",Interface:"USB 3.2 Gen 2","Form Factor":"Portable NVMe SSD"}}};
  const internal={type:"storage",title:"M.2 SSD",specsRaw:{manual:{Capacity:"1TB",Interface:"PCIe 4.0 x4 NVMe","Form Factor":"M.2 2280"}}};
  assert.deepEqual(catalog.specFacets(external),{capacity:"2TB",connection:"USB",location:"External"});
  assert.deepEqual(catalog.specFacets(internal),{capacity:"1TB",connection:"NVMe",location:"Internal"});
  assert.equal(catalog.matchesSpecFacets(external,["location:Internal"]),false);
});

test("laptop filters read RAM rather than graphics memory", () => {
  const p={type:"laptop",cpu:"Intel Core i7-13650HX",gpu:"NVIDIA RTX 5070 8GB GDDR7",ram:"32GB DDR5",title:"Legion 5"};
  assert.deepEqual(catalog.specFacets(p),{cpu:"Core i7",graphics:"RTX 5070",memory:"32GB"});
  assert.equal(catalog.matchesSpecFacets(p,["memory:8GB"]),false);
  // Links saved with an exact model still open the matching family.
  assert.equal(catalog.matchesSpecFacets(p,["cpu:Core i7-14700HX"]),true);
});

test("GPU filter recognizes video memory", () => {
  const p={type:"gpu",title:"ASUS Dual GeForce RTX 5060 Ti",gpu:"NVIDIA GeForce RTX 5060 Ti 16GB GDDR7"};
  assert.deepEqual(catalog.specFacets(p),{graphics:"RTX 5060 TI",vram:"16GB"});
});
