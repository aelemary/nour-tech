const test = require("node:test");
const assert = require("node:assert/strict");
const { plan, updates } = require("../../scripts/complement-catalog");
const detail = require("../../public/product-detail");
const shop = require("../../public/shop-config");

test("catalog additions fill gaps and never replace what is there", () => {
  const [f, kf, dell, ...rest] = plan([
    { id: "1", type: "cpu", title: "Intel Core i7-14700F BOX", images: ["a"], specs_raw: { manual: { Cores: "20", Cache: "mine" } } },
    { id: "2", type: "cpu", title: "Intel Core i9-14900KF BOX", images: ["a"], specs_raw: { manual: {} } },
    { id: "3", type: "laptop", title: "Dell Pro 14 PC14250 - Intel Core Ultra 5 235U", images: ["a"], specs_raw: { cpu: "Ultra 5", weight: "1.4 kg" } },
    { id: "4", type: "laptop", title: "Lenovo LOQ 15", images: ["a"], specs_raw: {} },
  ]);
  assert.equal(rest.length, 0);
  assert.equal(f.specs.Cache, undefined);
  assert.equal(f.specs["Boost Frequency"], "Up to 5.4 GHz");
  assert.match(kf.specs["Integrated Graphics"], /^None/);
  assert.equal(dell.specs.Weight, undefined);
  // The result keeps the processor and memory already on the listing.
  const rows = Object.fromEntries(detail.fullSpecs({ specsRaw: { ...dell.raw, manual: dell.specs } }));
  assert.equal(rows.Cpu, "Ultra 5");
  assert.match(rows.Ports, /Thunderbolt 4/);
});
test("photos picked by hand are left alone", () => {
  const [change] = plan([{ id: "1", type: "laptop", title: "Dell 15 DC15250", images: ["a", "b"], specs_raw: {} }]);
  assert.deepEqual(change.extra, []);
  const [single] = plan([{ id: "2", type: "laptop", title: "Dell 15 DC15250", images: ["a"], specs_raw: {} }]);
  assert.equal(single.extra.length, 2);
});
test("the winter theme ends by itself", () => {
  assert.equal(shop.activeSeason(new Date("2026-12-25T10:00:00Z")), "winter");
  assert.equal(shop.activeSeason(new Date("2027-02-28T21:30:00Z")), "winter");
  assert.equal(shop.activeSeason(new Date("2027-02-28T22:30:00Z")), "");
  const { applyShell } = require("../../lib/shell");
  assert.match(applyShell('<html lang="en">', new Date("2027-01-10T10:00:00Z")), /data-season="winter"/);
  assert.equal(applyShell('<html lang="en">', new Date("2027-03-02T10:00:00Z")), '<html lang="en">');
});
test("added specs can be edited in the admin form, which separates specs with commas", () => {
  for (const { specs } of updates) for (const value of Object.values(specs)) assert.doesNotMatch(value, /[,"]/);
});
