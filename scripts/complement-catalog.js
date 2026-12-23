// Fills gaps in existing listings from published specifications and official Dell photos.
//   node scripts/complement-catalog.js            shows what would change
//   node scripts/complement-catalog.js --apply    saves it, with a backup first
// It only adds: a spec that is already filled in is never replaced, and prices are never touched.
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const DELL = "https://i.dell.com/is/image/DellContent/content/dam/ss2/product-images/dell-client-products/notebooks/";

const cpu = (base, boost, cache, power, turbo, graphics) => ({
  "Base Frequency": `${base} GHz`, "Boost Frequency": `Up to ${boost} GHz`, Cache: `${cache} MB L3`, "Base Power": `${power} W`,
  ...(turbo ? { "Max Turbo Power": `${turbo} W` } : {}), "Integrated Graphics": graphics,
});
const NO_GPU = "None. Needs a separate graphics card.";

// Values must not contain commas: the admin form uses commas to separate specs.
// Photos listed here were each looked at first. `match` is tested against the listing title. Details that vary by unit are worded that way.
const updates = [
  { match: /Ryzen 5 5600\b/, type: "cpu", specs: cpu("3.5", "4.4", 32, 65, 0, NO_GPU) },
  { match: /Ryzen 5 7500F\b/, type: "cpu", specs: cpu("3.7", "5.0", 32, 65, 0, NO_GPU) },
  { match: /12400F\b/, type: "cpu", specs: cpu("2.5", "4.4", 18, 65, 117, NO_GPU) },
  { match: /14400F\b/, type: "cpu", specs: cpu("2.5", "4.7", 20, 65, 148, NO_GPU) },
  { match: /14700F\b/, type: "cpu", specs: cpu("2.1", "5.4", 33, 65, 219, NO_GPU) },
  { match: /14700K\b/, type: "cpu", specs: cpu("3.4", "5.6", 33, 125, 253, "Intel UHD Graphics 770") },
  { match: /14900K\b/, type: "cpu", specs: cpu("3.2", "6.0", 36, 125, 253, "Intel UHD Graphics 770") },
  { match: /14900KF\b/, type: "cpu", specs: cpu("3.2", "6.0", 36, 125, 253, NO_GPU) },
  { match: /270K Plus\b/, type: "cpu", specs: cpu("3.7", "5.5", 36, 125, 250, "Intel Graphics (4 Xe cores)") },
  {
    match: /PC14250/, type: "laptop",
    specs: {
      Weight: "From 1.35 kg", Dimensions: "313.7 x 225.3 x 18.9-20.4 mm", Battery: "45 Wh or 55 Wh (varies by unit)",
      Ports: "Thunderbolt 4; USB-C 10 Gbps; 2 x USB-A 5 Gbps; HDMI 2.1; RJ45; headset jack",
      "Memory Slots": "2 x DDR5 SODIMM (up to 64 GB)", Wireless: "Wi-Fi 6 or newer and Bluetooth (varies by unit)",
    },
  },
  {
    match: /PC16250/, type: "laptop",
    specs: {
      Weight: "From 1.92 kg", Dimensions: "358 x 251.8 x 18.9-20.9 mm", Battery: "45 Wh or 55 Wh (varies by unit)",
      Ports: "Thunderbolt 4; USB-C; 2 x USB-A 5 Gbps; HDMI 2.1; RJ45; headset jack",
      Wireless: "Wi-Fi 6 or newer and Bluetooth (varies by unit)",
    },
    images: [`${DELL}dell-pro/pc16250/media-gallery/gray/hd-fhd/laptop-dell-pro-pc16250-gy-hd-fhd-gallery-6.psd?fmt=jpg&wid=800`],
  },
  { match: /PB14250/, type: "laptop", specs: { Weight: "From 1.40 kg", Dimensions: "313.5 x 224 x 19.8-20 mm" } },
  {
    match: /Latitude (14 )?3450/, type: "laptop",
    specs: {
      Weight: "From 1.50 kg", Dimensions: "322.2 x 219.4 x 17.7-19.4 mm", Battery: "42 Wh or 54 Wh (varies by unit)",
      Ports: "USB-C (USB4) with charging and display; 3 x USB-A 5 Gbps; HDMI; RJ45; headset jack",
    },
  },
  {
    match: /Latitude (14 )?5450/, type: "laptop",
    specs: {
      Weight: "From 1.40 kg", Dimensions: "321.4 x 212 x 19.1-21 mm", Battery: "42 Wh or 54 Wh (varies by unit)",
      Ports: "2 x Thunderbolt 4; 2 x USB-A 5 Gbps; HDMI 2.1; headset jack", "Memory Slots": "2 x DDR5 SODIMM (up to 64 GB)",
    },
  },
  {
    match: /Vostro (15 )?3530/, type: "laptop",
    specs: {
      Battery: "41 Wh or 54 Wh (varies by unit)",
      Ports: "USB-C 5 Gbps; USB-A 5 Gbps; USB-A 2.0; HDMI 1.4; RJ45; SD card slot; headset jack",
      "Memory Slots": "2 x DDR4 SODIMM (up to 16 GB)",
    },
  },
  {
    match: /DC15250/, type: "laptop",
    specs: {
      Weight: "Up to 1.94 kg", Battery: "41 Wh or 54 Wh (varies by unit)",
      Ports: "USB-C 5 Gbps; USB-A 5 Gbps; USB-A 2.0; HDMI 1.4; SD card slot; headset jack", "Memory Slots": "2 x SODIMM (up to 16 GB)",
    },
    images: [3, 6].map((number) => `${DELL}dell/dell-15-intel-3530/media-gallery/laptop-dell-dc15250nt-sl-metal-fpr-gallery-${number}.psd?fmt=jpg&wid=1200&bgc=255,255,255`),
  },
];

const isDell = (url) => { try { return new URL(url).hostname === "i.dell.com"; } catch { return false; } };

// Pure planning step, so it can be tested without a database.
function plan(products) {
  return products.flatMap((product) => {
    const update = updates.find((item) => item.type === product.type && item.match.test(product.title));
    const raw = product.specs_raw && typeof product.specs_raw === "object" ? product.specs_raw : {};
    const have = new Set([...Object.keys(raw), ...Object.keys(raw.manual || {})].map((key) => key.toLowerCase()));
    const specs = Object.fromEntries(Object.entries(update?.specs || {}).filter(([key]) => !have.has(key.toLowerCase())));
    const images = (product.images || []).filter(Boolean);
    // Listings that already have several photos were chosen by hand and get no extras.
    const extra = images.length < 2 ? update?.images || [] : [];
    // Photos linked from Dell are often blocked on other sites, so the shop keeps its own copy.
    const move = images.filter(isDell);
    return Object.keys(specs).length || extra.length || move.length ? [{ product, raw, specs, images, extra, move }] : [];
  });
}

async function main() {
  for (const line of fs.readFileSync(path.join(root, ".env"), "utf8").split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at > 0 && !line.trim().startsWith("#")) process.env[line.slice(0, at).trim()] ||= line.slice(at + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  const base = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error("The Supabase address or service key is missing from .env");
  const bucket = process.env.SUPABASE_STORAGE_BUCKET || "laptop-images";
  const call = async (url, options = {}) => {
    const response = await fetch(url, { ...options, headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers }, signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`${response.status} ${(await response.text()).slice(0, 200)}`);
    return response;
  };
  const products = await (await call(`${base}/rest/v1/products?select=id,type,title,images,specs_raw&order=title.asc&limit=1000`)).json();
  const changes = plan(products);
  for (const { product, specs, extra, move } of changes) {
    console.log(`\n${product.title}`);
    for (const [label, value] of Object.entries(specs)) console.log(`  + ${label}: ${value}`);
    for (const url of extra) console.log(`  + photo ${url}`);
    if (move.length) console.log(`  ~ copy ${move.length} Dell-linked photo(s) into the shop's storage`);
  }
  console.log(`\n${changes.length} of ${products.length} listings have something to add.`);
  if (!process.argv.includes("--apply")) return console.log("Nothing was saved. Run again with --apply to save.");

  const backup = path.join(root, `catalog-backup-${Date.now()}.json`);
  fs.writeFileSync(backup, JSON.stringify(changes.map(({ product }) => product), null, 2));
  console.log(`Previous values saved to ${path.basename(backup)}`);
  const stored = new Map();
  const store = async (url) => {
    if (stored.has(url)) return stored.get(url);
    let result = "";
    try {
      let response;
      // Dell drops requests that come too quickly, so go slowly and try again.
      for (let attempt = 1; !response?.ok && attempt <= 4; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
        response = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null);
      }
      if (!response) throw new Error("photo unavailable");
      const type = (response.headers.get("content-type") || "").split(";")[0];
      const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[type];
      if (!response.ok || !extension) throw new Error(`photo unavailable (${response.status})`);
      const name = `official-${url.split("/").pop().split("?")[0].replace(/\.\w+$/, "").replace(/[^\w-]/g, "-")}.${extension}`;
      await call(`${base}/storage/v1/object/${bucket}/${name}`, { method: "POST", headers: { "Content-Type": type, "x-upsert": "true" }, body: Buffer.from(await response.arrayBuffer()) });
      result = `${base}/storage/v1/object/public/${bucket}/${name}`;
    } catch (error) { console.warn(`  skipped ${url.split("/").pop()}: ${error.message}`); }
    stored.set(url, result);
    return result;
  };
  let saved = 0;
  for (const { product, raw, specs, images, extra, move } of changes) {
    const next = [];
    for (const url of images) next.push(move.includes(url) ? (await store(url)) || url : url);
    for (const url of extra) { const copy = await store(url); if (copy && !next.includes(copy)) next.push(copy); }
    const body = {
      ...(Object.keys(specs).length ? { specs_raw: { ...raw, manual: { ...(raw.manual || {}), ...specs } } } : {}),
      ...(next.join() !== images.join() ? { images: next } : {}),
    };
    if (!Object.keys(body).length) continue;
    await call(`${base}/rest/v1/products?id=eq.${product.id}`, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(body) });
    saved += 1;
  }
  console.log(`Saved ${saved} listings.`);
}

module.exports = { plan, updates };
if (require.main === module) main().catch((error) => { console.error(error.message); process.exitCode = 1; });
