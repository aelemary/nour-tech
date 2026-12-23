// Specification selection and the product page layout. The server renders it; laptop.js adds behaviour.
(function () {
  const node = typeof module === "object" && module.exports;
  const catalog = node ? require("./catalog-categories") : window.NourCatalog;
  const card = node ? require("./product-card") : window.NourCard;
  const shop = node ? require("./shop-config") : window.NourShop;
  const { esc } = card;

  const normalize = (value = "") => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const humanize = (key) => String(key || "").replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ").trim().replace(/\b[a-z]/g, (char) => char.toUpperCase());

  function flatten(value, trail = [], items = [], limit = 400) {
    if (items.length >= limit || value == null || value === "") return items;
    if (Array.isArray(value)) value.forEach((entry) => flatten(entry, trail, items, limit));
    else if (typeof value === "object") Object.entries(value).forEach(([key, entry]) => flatten(entry, trail.concat(humanize(key)), items, limit));
    else if (trail.length) items.push({ label: trail.join(" / "), value: String(value) });
    return items;
  }

  // Most specific source first: manual entries, then Icecat, then imported fields.
  function entriesOf(product) {
    const raw = product.specsRaw || {};
    const flat = (source) => source && typeof source === "object" && !Array.isArray(source)
      ? Object.entries(source).filter(([, value]) => value != null && value !== "" && typeof value !== "object")
        .map(([label, value]) => ({ label: humanize(label), value: String(value) })) : [];
    return [...flat(raw.manual), ...flat(raw.icecat?.specs), ...flat(raw.specs), ...flat(raw), ...flatten(raw)]
      .filter((entry) => normalize(entry.label) !== "availability");
  }

  const COMMON = [
    ["Processor", ["processor model", "processor family", "cpu", "processor"]],
    ["Graphics", ["discrete graphics card model", "graphics adapter", "graphics processor", "gpu", "graphics"]],
    ["Memory", ["internal memory", "system memory", "ram", "memory"]],
    ["Storage", ["total storage capacity", "ssd capacity", "storage", "hdd capacity"]],
    ["Display", ["display", "display diagonal", "screen size"]],
    ["Operating System", ["operating system installed", "operating system", "os"]],
    ["Battery", ["battery", "battery capacity"]],
    ["Weight", ["weight"]], ["Ports", ["ports"]], ["Memory Slots", ["memory slots"]], ["Wireless", ["wireless"]],
    ["Model", ["model", "product code", "part number", "mpn"]],
  ];
  const MODEL = ["Model", ["model", "product code", "part number", "mpn"]];
  const FIELDS = {
    gpu: [
      ["Graphics Processor", ["graphics processor", "gpu", "graphics processor family"]],
      ["Video Memory", ["video memory", "discrete graphics card memory", "graphics card memory"]],
      ["Memory Type", ["memory type", "graphics card memory type"]], ["Memory Bus", ["memory bus"]],
      ["Interface", ["interface", "interface type", "host interface"]],
      ["Ports", ["display outputs", "ports"]],
      ["Power Connectors", ["power connectors"]],
      ["Recommended PSU", ["recommended psu", "minimum system power supply"]],
      ["Dimensions", ["dimensions"]], MODEL,
    ],
    cpu: [
      ["Processor", ["processor model", "processor family", "cpu"]], ["Cores", ["cores", "processor cores"]],
      ["Threads", ["threads", "processor threads"]], ["Base Frequency", ["base frequency", "processor base frequency"]],
      ["Boost Frequency", ["boost frequency", "processor boost frequency", "turbo frequency"]],
      ["Socket", ["socket", "processor socket"]], ["Cache", ["cache", "processor cache"]], ["Base Power", ["base power"]], ["Max Turbo Power", ["max turbo power"]], ["Integrated Graphics", ["integrated graphics"]], ["Packaging", ["packaging"]], MODEL,
    ],
    motherboard: [
      ["Socket", ["socket", "processor socket"]], ["Chipset", ["chipset", "motherboard chipset"]],
      ["Memory Type", ["memory type", "memory support"]], ["Memory Slots", ["memory slots", "number of memory slots"]],
      ["Max Memory", ["max memory", "maximum memory", "maximum internal memory"]],
      ["Form Factor", ["form factor", "motherboard form factor"]], ["Networking", ["networking", "ethernet lan"]], MODEL,
    ],
    hdd: [
      ["Capacity", ["capacity", "hdd capacity", "storage capacity"]], ["Interface", ["interface"]],
      ["Drive Size", ["form factor", "hdd size", "drive size"]], ["Speed", ["speed", "hdd speed", "read speed"]], MODEL,
    ],
    storage: [
      ["Capacity", ["capacity", "ssd capacity", "storage capacity"]], ["Drive Type", ["storage type", "drive type", "storage media"]],
      ["Interface", ["interface", "host interface"]], ["Form Factor", ["form factor", "ssd form factor"]],
      ["Read Speed", ["read speed", "sequential read"]], ["Write Speed", ["write speed", "sequential write"]], MODEL,
    ],
    ram: [
      ["Capacity", ["capacity", "memory capacity", "internal memory"]], ["Memory Type", ["memory type", "internal memory type"]],
      ["Speed", ["speed", "memory speed", "memory clock speed"]], ["Form Factor", ["form factor", "memory form factor"]], MODEL,
    ],
    monitor: [
      ["Display Size", ["screen size", "display diagonal"]], ["Resolution", ["resolution", "display resolution"]],
      ["Panel Type", ["panel type", "display technology"]], ["Refresh Rate", ["refresh rate", "maximum refresh rate"]],
      ["Response Time", ["response time"]], ["Ports", ["ports"]], MODEL,
    ],
    printer: [
      ["Print Technology", ["print technology"]], ["Colour", ["colour", "color"]], ["Print Speed", ["print speed", "printing speed"]],
      ["Resolution", ["print resolution", "maximum resolution", "resolution"]], ["Connectivity", ["connectivity", "wi fi"]], MODEL,
    ],
    power: [
      ["Power", ["total power", "rated power", "power"]], ["Efficiency", ["80 plus certification", "efficiency"]],
      ["Form Factor", ["form factor"]], ["Cooling", ["fan diameter", "cooling"]], MODEL,
    ],
  };

  // The order of `keys` decides, not the order the specs were saved in. A looser match must
  // contain the whole key, so "Video Memory" can never pick up "Memory Bus".
  function findSpec(entries, keys) {
    const wanted = keys.map(normalize).filter(Boolean);
    for (const key of wanted) {
      const exact = entries.find((entry) => normalize(entry.label) === key);
      if (exact) return exact.value;
    }
    for (const key of wanted.filter((name) => name.includes(" "))) {
      const partial = entries.find((entry) => ` ${normalize(entry.label)} `.includes(` ${key} `));
      if (partial) return partial.value;
    }
    return "";
  }

  // Imported laptop fields run upgrade notes on after the value; those stay under full details.
  const tidy = (value) => String(value).split(/\s+(?=(?:Memory Slots?|Max(?:imum)? Memory|Storage Slots?|Max(?:imum)? Storage)\b)/)[0].trim();

  function curatedSpecs(product) {
    const entries = entriesOf(product);
    const rows = [], labels = new Set(), values = new Set();
    const add = (label, value) => {
      const clean = tidy(value || "");
      const key = normalize(label), content = normalize(clean) || clean;
      if (!clean || labels.has(key) || (values.has(content) && !/^\d+$/.test(content))) return;
      rows.push([label, clean]); labels.add(key); values.add(content);
    };
    if (!FIELDS[product.type]) {
      add("Processor", product.cpu); add("Graphics", product.gpu); add("Memory", product.ram);
      add("Storage", product.storage); add("Display", product.display);
    }
    (FIELDS[product.type] || COMMON).forEach(([label, keys]) => add(label, findSpec(entries, keys)));
    (product.componentSpecs || []).forEach(([label, value]) => {
      if (label !== "GPU" && label !== "Screen Size") add(label, value);
    });
    return rows.slice(0, 14);
  }

  function fullSpecs(product) {
    const raw = product.specsRaw || {};
    const { manual, icecat, manufacturer_url: _link, ...imported } = raw;
    const icecatSpecs = icecat?.specs && !Array.isArray(icecat.specs) ? icecat.specs : {};
    // A value typed in by hand wins over the imported one with the same name.
    const typed = new Set(Object.keys(manual || {}).map(normalize));
    const rest = Object.fromEntries(Object.entries({ ...imported, ...icecatSpecs }).filter(([key]) => !typed.has(normalize(key))));
    const source = { ...rest, ...(manual || {}) };
    const seen = new Set();
    return flatten(source).filter(({ label, value }) => {
      const key = normalize(label) + ":" + normalize(value);
      if (normalize(label) === "availability" || seen.has(key)) return false;
      seen.add(key); return true;
    }).map(({ label, value }) => [label, value]);
  }

  // A description that only repeats the title or lists the specs again is not shown up front.
  function describe(product) {
    let text = String(product.description || "").replace(/\s+/g, " ").trim();
    for (const name of [product.title, product.shortName]) {
      const lead = String(name || "").replace(/\s+/g, " ").trim();
      if (!lead || !text.toLowerCase().startsWith(lead.toLowerCase())) continue;
      const rest = text.slice(lead.length).replace(/^[\s.,:;–—-]+/, "");
      if (!rest) { text = ""; break; }
      if (/^(?:Processor|Graphics|Memory|Storage|Display)\s*:/i.test(rest)) text = rest;
    }
    const dump = (text.match(/\b(?:Processor|Graphics|Memory|Storage|Display|Capacity|Interface)\s*:/gi) || []).length >= 2;
    return dump ? { summary: "", extra: text } : { summary: text, extra: "" };
  }

  const specList = (rows, className) => `<dl class="${className}">${rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd dir="auto">${esc(value)}</dd></div>`).join("")}</dl>`;

  function render(product, lang = "en") {
    const ar = lang === "ar";
    const t = (en, arabic) => (ar ? arabic : en);
    const name = product.title || product.shortName;
    const images = (product.images || []).filter(Boolean);
    if (!images.length) images.push("/data/nourtechsmall.png");
    const { summary, extra } = describe(product);
    const available = product.available !== false;
    const priced = card.hasPrice(product.price);
    const warranty = Number(product.warranty) > 0
      ? t(`${product.warranty}-year warranty`, card.warrantyLabel(product.warranty, "ar"))
      : t("Ask us about the warranty", "اسألنا عن الضمان");
    const ask = t(`Hello, I'm asking about: ${name}`, `السلام عليكم، بسأل عن: ${name}`);
    const full = fullSpecs(product);
    const slides = images.map((src, index) => `<li class="gallery-slide"><img${index ? "" : ' class="server-product-image"'} src="${esc(src)}" width="800" height="600" alt="${esc(name)} ${index + 1}" ${index ? 'loading="lazy"' : 'fetchpriority="high"'} decoding="async" /></li>`).join("");
    const thumbs = images.length > 1 ? `<div class="gallery-thumbs" data-gallery-thumbs>${images.map((src, index) => {
      const small = card.thumbnail(src);
      return `<button type="button" data-slide="${index}" aria-label="${t("Photo", "صورة")} ${index + 1}"${index ? "" : ' aria-current="true"'}><img src="${esc(small)}"${small === src ? "" : ` data-full="${esc(src)}"`} alt="" width="80" height="60" loading="lazy" decoding="async" /></button>`;
    }).join("")}</div>` : "";
    const actions = available && priced
      ? `<button type="button" class="btn btn-primary" data-buy-now="${esc(product.id)}">Buy Now</button>
        <button type="button" class="btn btn-outline" data-add-cart="${esc(product.id)}">Add to Cart</button>` : "";
    const payments = shop.payments.map((method) => (ar ? method.ar : method.en)).join(t(" or ", " أو "));
    return `<div class="detail-gallery">
      <ul class="gallery-track" data-gallery tabindex="0" aria-label="Product images">${slides}</ul>
      ${thumbs}
    </div>
    <div class="detail-heading">
      <nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${catalog.url(product.type, lang)}">${esc(catalog.heading(product.type))}</a></nav>
      <span class="product-category">${esc(product.company?.name || "Nour Tech")}</span>
      <h1 class="detail-title${name.length > 70 ? " is-long" : ""}">${esc(name)}</h1>
      ${product.cardSpecs ? `<p class="detail-summary" dir="auto">${esc(product.cardSpecs)}</p>` : ""}
      <a class="detail-score" href="#nt-reviews" hidden></a>
    </div>
    <aside class="detail-purchase" aria-label="${t("Price and delivery", "السعر والتوصيل")}">
      <p class="detail-price">${esc(card.priceLabel(product.price))}</p>
      <p class="stock-state${available ? "" : " stock-out"}">${available ? "In stock" : "Out of stock"}</p>
      <div class="btn-stack">${actions}<a class="btn ${actions ? "btn-quiet" : "btn-primary"}" href="/contact.html" data-whatsapp-link data-whatsapp-text="${esc(ask)}" target="_blank" rel="noopener noreferrer">${available ? "Ask on WhatsApp" : "Ask when it’s back"}</a></div>
      <div id="order-status" class="order-status" role="status"></div>
      <ul class="purchase-facts" data-i18n-ignore>
        <li><strong>${t("Delivery in 0–2 business days", "توصيل خلال 0–2 يوم عمل")}</strong><span>${t(`EGP ${shop.NEAR_FEE} in Cairo and Giza, EGP ${shop.FAR_FEE} elsewhere`, `${shop.NEAR_FEE} جنيه للقاهرة والجيزة، ${shop.FAR_FEE} جنيه لباقي المحافظات`)}</span></li>
        <li><strong>${payments}</strong><span>${t("No online payment on this site", "مفيش دفع أونلاين على الموقع")}</span></li>
        <li><strong>${warranty}</strong><span><a href="/shipping-returns.html">${t("14-day returns and warranty terms", "الاسترجاع خلال 14 يوم وشروط الضمان")}</a></span></li>
      </ul>
      <div class="purchase-foot"><button type="button" class="link-button" data-compare="${esc(product.id)}" data-compare-text data-i18n-ignore>${t("Compare", "قارن")}</button>
      <span class="field-hint" id="product-view-count" data-i18n-ignore${Number.isSafeInteger(product.views) ? "" : " hidden"}>${Number.isSafeInteger(product.views) ? `${t("Views", "المشاهدات")} · ${product.views.toLocaleString(ar ? "ar-EG" : "en-EG")}` : ""}</span></div>
    </aside>
    <section class="detail-specs" id="nt-specs">
      ${summary ? `<p class="detail-description" dir="auto">${esc(summary)}</p>` : ""}
      <h2>Specifications</h2>
      ${specList(curatedSpecs(product), "spec-table")}
      <details class="full-specs"><summary>Full product details</summary>
        <p dir="auto"><strong>${esc(product.title)}</strong></p>${extra ? `<p dir="auto">${esc(extra)}</p>` : ""}
        ${full.length ? specList(full, "spec-table") : ""}
      </details>
    </section>
    ${actions ? `<div class="buy-bar" data-buy-bar hidden><strong>${esc(card.priceLabel(product.price))}</strong><button type="button" class="btn btn-primary" data-bar-add>Add to Cart</button></div>` : ""}`;
  }

  const api = { curatedSpecs, fullSpecs, findSpec, describe, render };
  if (node) module.exports = api;
  else window.NourDetail = api;
})();
