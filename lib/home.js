// Builds the homepage sections from live catalog data.
const catalog = require("../public/catalog-categories");
const { arabicText } = require("../public/i18n");
const card = require("../public/product-card");
const shop = require("../public/shop-config");
const { esc } = card;

const money = (value) => Number(value).toLocaleString("en-US");
const TILE_ORDER = ["laptop", "gpu", "storage", "hdd", "ram", "cpu", "motherboard", "desktop", "monitor", "printer", "power", "accessory"];
const BUDGETS = [[0, 40000], [40000, 60000], [60000, 100000], [100000, 0]];

function build(products, lang, renderCards) {
  const ar = lang === "ar";
  const t = (en, arabic) => (ar ? arabic : en);
  const heading = (type) => t(catalog.heading(type), arabicText[catalog.heading(type)] || catalog.heading(type));
  const ranked = catalog.sortProducts(products).filter((product) => product.available !== false && card.hasPrice(product.price));
  const laptops = ranked.filter((product) => product.type === "laptop");
  const base = catalog.url("laptop", lang);
  const shown = new Set();
  // Prefer products not already shown higher up, but never leave a row short.
  const pick = (list, count) => {
    const fresh = list.filter((product) => !shown.has(product.id));
    const chosen = (fresh.length >= count ? fresh : list).slice(0, count);
    chosen.forEach((product) => shown.add(product.id));
    return chosen;
  };
  const row = (id, title, items, link, linkText) => items.length ? `<section class="store-product-section" aria-labelledby="${id}"><div class="catalog-heading"><h2 id="${id}">${title}</h2>${link ? `<a class="store-view-all" href="${esc(link)}">${linkText}</a>` : ""}</div><div class="store-product-grid">${renderCards(items, lang)}</div></section>` : "";

  const low = laptops.length ? Math.min(...laptops.map((product) => Number(product.price))) : 0;
  const hero = `<section class="home-hero" aria-labelledby="hero-title"><span class="hero-snow" aria-hidden="true"><i></i><i></i><i></i></span><div>
      <p class="hero-season">${t("Cold outside? Upgrade your setup.", "الجو برد؟ خليك في البيت وطوّر جهازك.")}</p>
      <h1 id="hero-title">${low ? t(`Laptops from <span>EGP ${money(low)}</span>`, `لابات من <span>${money(low)} جنيه</span>`) : t("Laptops and PC parts in Egypt", "لابات وقطع كمبيوتر في مصر")}</h1>
      <p>Found the same product for less? Contact us and we’ll match the price.</p>
      <div class="hero-actions"><a class="btn btn-light" href="${base}">Shop laptops</a><a class="btn btn-ghost" href="${catalog.url("components", lang)}">Shop components</a></div>
    </div><img src="/hero-hardware-studio.webp" width="1672" height="941" alt="" fetchpriority="high"></section>`;

  const counts = new Map();
  products.forEach((product) => counts.set(product.type, (counts.get(product.type) || 0) + 1));
  // A category with a single product stays in the catalog but does not take a homepage tile.
  const tiles = TILE_ORDER.filter((type) => counts.get(type) >= 2).map((type) =>
    `<a href="${catalog.url(type, lang)}" data-type="${type}"><img src="/categories/${type}.webp" width="512" height="512" alt="" loading="lazy" decoding="async">${esc(heading(type))}</a>`).join("");
  const categories = tiles ? `<nav class="nt-rack" aria-labelledby="category-heading"><h2 id="category-heading">Browse by category</h2><div id="category-tiles">${tiles}</div></nav>` : "";

  // "Best sellers" is only claimed when real orders back it up.
  const sold = ranked.filter((product) => product.signal === "sold");
  const viewed = ranked.filter((product) => product.signal);
  const popular = sold.length >= 4 ? row("popular", t("Best sellers", "الأكثر مبيعًا"), pick(sold, 8))
    : viewed.length >= 4 ? row("popular", t("Popular right now", "الأكثر طلبًا دلوقتي"), pick(viewed, 8)) : "";

  const budgets = BUDGETS.map(([min, max]) => {
    const items = laptops.filter((product) => product.price >= min && (!max || product.price <= max));
    if (!items.length) return "";
    const params = new URLSearchParams({ ...(min ? { minPrice: min } : {}), ...(max ? { maxPrice: max } : {}) });
    const label = !min ? t(`Under EGP ${money(max)}`, `أقل من ${money(max)} جنيه`)
      : !max ? t(`Over EGP ${money(min)}`, `أكتر من ${money(min)} جنيه`)
        : t(`EGP ${money(min)} – ${money(max)}`, `${money(min)} – ${money(max)} جنيه`);
    return `<a href="${base}?${esc(params.toString())}"><strong>${label}</strong><span>${t(`${items.length} ${items.length === 1 ? "laptop" : "laptops"}`, `${items.length} لابتوب`)}</span></a>`;
  }).join("");
  const affordable = laptops.filter((product) => product.price < 50000);
  const budgetRow = laptops.length ? `<section class="store-product-section" aria-labelledby="budget"><div class="catalog-heading"><h2 id="budget">${t("Laptops by budget", "لابات حسب ميزانيتك")}</h2><a class="store-view-all" href="${base}">View all ${counts.get("laptop")}</a></div><nav class="budget-links" aria-labelledby="budget">${budgets}</nav><div class="store-product-grid">${renderCards(pick(affordable.length >= 4 ? affordable : catalog.sortProducts(laptops, "price-asc"), 4), lang)}</div></section>` : "";

  const gaming = laptops.filter((product) => /\b(?:RTX|GTX|RX)\s*\d/i.test(`${product.gpu} ${product.title}`));
  const gamingRow = gaming.length >= 4 ? row("gaming", t("Gaming laptops", "لابات جيمنج"), pick(gaming, 4), `${base}?search=RTX`, t("See all gaming laptops", "شوف كل لابات الجيمنج")) : "";
  const upgrades = ["storage", "ram", "gpu", "cpu", "hdd", "motherboard"].flatMap((type) => pick(ranked.filter((product) => product.type === type), 1));
  const upgradeRow = row("upgrades", t("Upgrade your PC", "طوّر جهازك"), upgrades.slice(0, 4), catalog.url("components", lang), t("See all components", "شوف كل القطع"));

  const brandCounts = new Map();
  // Only brands a customer can buy today: in stock, with a price.
  ranked.forEach((product) => {
    const name = product.company?.name?.trim();
    if (name && catalog.brandLogo(name)) brandCounts.set(name, (brandCounts.get(name) || 0) + 1);
  });
  const logos = new Set();
  const brands = [...brandCounts].sort((a, b) => b[1] - a[1]).filter(([name]) => !logos.has(catalog.brandLogo(name)) && logos.add(catalog.brandLogo(name))).slice(0, 10)
    .map(([name]) => `<a href="${catalog.url("", lang)}?brand=${encodeURIComponent(name)}" title="${esc(name)}"><img src="/brands/${catalog.brandLogo(name)}" alt="${esc(name)}" width="120" height="44" loading="lazy" decoding="async"${name.toLowerCase() === "addlink" ? ' class="brand-option-logo-inverse"' : ""}></a>`).join("");
  const brandRow = brands ? `<nav class="brand-row" aria-labelledby="brand-heading"><h2 id="brand-heading">${t("Shop by brand", "تسوّق حسب الماركة")}</h2><div>${brands}</div></nav>` : "";

  const benefits = [
    [t("Delivery in 0–2 business days", "توصيل خلال 0–2 يوم عمل"), t(`EGP ${shop.NEAR_FEE} Cairo and Giza, EGP ${shop.FAR_FEE} elsewhere`, `${shop.NEAR_FEE} جنيه للقاهرة والجيزة، ${shop.FAR_FEE} لباقي المحافظات`), "M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4m10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4"],
    [shop.payments.map((method) => (ar ? method.ar : method.en)).join(t(" or ", " أو ")), t("Nothing to pay on the website", "مش هتدفع حاجة على الموقع"), "M3 6h18v12H3zM3 10h18M7 15h4"],
    [t("Brand-new with warranty", "جديد وبضمان"), t("The period is on every product page", "المدة مكتوبة في صفحة كل منتج"), "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4"],
    [t("14-day returns", "استرجاع خلال 14 يوم"), t("No restocking fee", "من غير رسوم استرجاع"), "M4 8h11a5 5 0 0 1 0 10H8M4 8l4-4M4 8l4 4"],
  ].map(([title, text, path]) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg><p><strong>${title}</strong><span>${text}</span></p></li>`).join("");

  return {
    low,
    top: `${hero}<ul class="benefits" aria-label="${t("Why shop here", "ليه تشتري من هنا")}">${benefits}</ul>${categories}`,
    products: popular + budgetRow + gamingRow + upgradeRow + brandRow,
  };
}

module.exports = { build };
