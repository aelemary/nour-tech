// Builds the homepage sections from live catalog data.
const catalog = require("../public/catalog-categories");
const { arabicText } = require("../public/i18n");
const card = require("../public/product-card");
const shop = require("../public/shop-config");
const { esc } = card;

const PER_CATEGORY = 8;
const slides = [
  ["h1", "THE LOWEST PRICES IN EGYPT.", "Found the same product for less? Contact us and we’ll match the price.", ["laptop", "components"], "/hero-hardware-studio.webp", "Show combined hardware slide"],
  ["h2", "POWER MEETS PORTABILITY.", "Find a laptop for gaming, work or study.", ["laptop"], "/hero-laptop-studio.webp", "Show laptop slide"],
  ["h2", "BUILD IT YOUR WAY.", "Choose the graphics card, memory and storage for your next build.", ["components"], "/hero-gpu-studio.webp", "Show graphics card slide"],
];

function build(products, lang, renderCards) {
  const ar = lang === "ar";
  const t = (en, arabic) => (ar ? arabic : en);
  const heading = (type) => t(catalog.heading(type), arabicText[catalog.heading(type)] || catalog.heading(type));
  const hero = `<section class="home-hero" aria-label="Featured hardware" aria-roledescription="carousel" data-carousel>
    ${slides.map(([tag, title, text, links, image], index) => `<div class="hero-slide" data-slide${index ? " hidden" : ""}><div>
      <p class="hero-brand">Nour Tech</p>
      <${tag}>${title}</${tag}>
      <p>${text}</p>
      <div class="hero-actions">${links.map((type, at) => `<a class="btn ${at ? "btn-ghost" : "btn-light"}" href="${catalog.url(type, lang)}">${type === "laptop" ? "Shop laptops" : "Shop components"}</a>`).join("")}</div>
    </div><img ${index ? "data-src" : "src"}="${image}" width="1672" height="941" alt=""${index ? "" : ' fetchpriority="high"'}></div>`).join("")}
    <span class="hero-snow" aria-hidden="true"><i></i><i></i><i></i></span>
    <div class="hero-controls" hidden>${slides.map((slide, index) => `<button type="button" data-dot aria-label="${slide[5]}" aria-pressed="${!index}"></button>`).join("")}<button type="button" data-pause>Pause slides</button></div>
  </section>`;

  const types = catalog.typesBySize(products);
  const tiles = types.map((type) =>
    `<a href="${catalog.url(type, lang)}" data-type="${type}"><img src="/categories/${type}.webp" width="512" height="512" alt="" loading="lazy" decoding="async">${esc(heading(type))}</a>`).join("");
  const arrow = (step, label, path) => `<button type="button" class="rail-arrow" data-rail-step="${step}" aria-label="${label}" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg></button>`;
  const arrows = (back, next) => arrow(-1, back, "M15 5l-7 7 7 7") + arrow(1, next, "M9 5l7 7-7 7");
  const categories = tiles ? `<nav class="nt-rack" aria-labelledby="category-heading" data-rail>
    <div class="catalog-heading"><h2 id="category-heading">Browse by category</h2><div class="rail-links">${arrows(t("Previous categories", "الأقسام السابقة"), t("More categories", "أقسام أكتر"))}</div></div>
    <div id="category-tiles" class="product-rail" data-rail-track>${tiles}</div></nav>` : "";

  const ranked = catalog.sortProducts(products).filter((product) => product.available !== false && card.hasPrice(product.price));
  const rows = types.map((type) => {
    const all = products.filter((product) => product.type === type);
    const items = catalog.sortProducts(all).slice(0, PER_CATEGORY);
    const link = esc(catalog.url(type, lang));
    const more = all.length > items.length ? `<a class="rail-more" href="${link}">${t(`See all ${all.length}`, `شوف الكل (${all.length})`)}</a>` : "";
    return `<section class="store-product-section" aria-labelledby="row-${type}" data-rail>
      <div class="catalog-heading"><h2 id="row-${type}">${esc(heading(type))}</h2><div class="rail-links"><a class="store-view-all" href="${link}">${t(`See all ${all.length}`, `شوف الكل (${all.length})`)}</a>${arrows(t("Previous products", "المنتجات السابقة"), t("More products", "منتجات أكتر"))}</div></div>
      <div class="product-rail" data-rail-track>${renderCards(items, lang)}${more}</div></section>`;
  }).join("");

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
    top: hero + categories,
    products: `${rows}${brandRow}<ul class="benefits" aria-label="${t("Why shop here", "ليه تشتري من هنا")}">${benefits}</ul>`,
  };
}

module.exports = { build };
