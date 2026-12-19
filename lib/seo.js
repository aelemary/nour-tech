const catalog = require("../public/catalog-categories");
const { componentSpecs } = require("./catalog-card");

const SITE_URL = "https://nourtecheg.com";
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const serializeJson = (value) => JSON.stringify(value).replace(/</g, "\\u003c");
const productUrl = (product, lang='en') => SITE_URL + catalog.productPath(product,lang);
function identifiers(p) {
  const m = p.specsRaw?.manual || {};
  const mpn = String(m['Part Number'] || m.MPN || '').trim();
  const gtin = String(m.GTIN || m.EAN || m.UPC || '').replace(/[ -]/g,'');
  const valid = /^(?:\d{8}|\d{12,14})$/.test(gtin) && !/^(.)\1+$/.test(gtin) &&
    [...gtin].reverse().reduce((sum,n,i)=>sum+Number(n)*(i%2?3:1),0)%10===0;
  return { ...(/^[a-z0-9][a-z0-9._/-]{2,69}$/i.test(mpn) && !/^(unknown|none|null|n\/a)$/i.test(mpn)?{mpn}:{}), ...(valid?{gtin}:{}) };
}
function available(p) {return !/^(out of stock|unavailable|sold out|false|0)$/i.test(String(p.specsRaw?.manual?.Availability ?? '').trim())}
const hasPrice = (value) => value !== null && value !== undefined && String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) > 0;
const priceLabel = (value) => hasPrice(value) ? new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value)) : "Contact for price";
const productViewText = (count) => Number.isSafeInteger(count) && count >= 0 ? `Views · ${count.toLocaleString("en-EG")}` : "";

function resolveImageUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, SITE_URL);
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) {
      url.hash = "";
      return url.href;
    }
  } catch (_) { /* Ignore malformed image URLs. */ }
  return null;
}

const PLACEHOLDER_IMAGE = `${SITE_URL}/data/nourtechsmall.png`;
const imageUrl = (value) => resolveImageUrl(value) || PLACEHOLDER_IMAGE;

function productImageUrls(product) {
  const images = product.images || [];
  return [...new Set(images.map(resolveImageUrl).filter((url) => url && url !== PLACEHOLDER_IMAGE))];
}

function productFeedDescription(product) {
  const clean = (value) => String(value ?? "").replace(/\s+/g, " ").trim();
  const description = clean(product.description) || clean(product.shortName) || clean(product.title);
  const lines = [description];
  const specs = product.type === "laptop"
    ? [
      ["Processor", product.cpu], ["Graphics", product.gpu], ["Memory", product.ram],
      ["Storage", product.storage], ["Display", product.display],
    ] : componentSpecs(product);
  const existing = description.toLowerCase();
  for (const [label, rawValue] of specs) {
    const value = clean(rawValue);
    if (value && !existing.includes(value.toLowerCase())) lines.push(`${label}: ${value}`);
  }
  return Array.from(lines.filter(Boolean).join("\n")).slice(0, 5000).join("");
}

function reviewAverage(rows) {
  return (rows.reduce((sum, row) => sum + row.rating, 0) / rows.length).toFixed(1);
}

function renderReviews(rows) {
  if (!rows.length) return '<section class="panel" id="nt-reviews"><h2>Customer reviews</h2><p>No reviews yet. Be the first to review this product.</p></section>';
  const score = reviewAverage(rows) + " / 5 ★ (" + rows.length + ")";
  const articles = rows.map(row => {
    const name = row.public_name ? " · " + escapeHtml(row.public_name) : "";
    const date = new Date(row.created_at).toLocaleDateString("en-GB", {timeZone:"UTC"});
    return `<article><strong>${"★".repeat(row.rating)} · ${date}${name}</strong><p dir="auto">${escapeHtml(row.comment)}</p></article>`;
  }).join("");
  return `<section class="panel" id="nt-reviews"><h2>Customer reviews</h2><div data-i18n-ignore><strong>${score}</strong>${articles}</div></section>`;
}

function productSchema(product, rows = [], lang="en") {
  if (!hasPrice(product.price) && !rows.length) return null;
  const named = rows.filter(row => row.public_name?.trim()).map(row => ({
    "@type": "Review", author: { "@type": "Person", name: row.public_name },
    datePublished: new Date(row.created_at).toISOString().slice(0, 10),
    reviewBody: row.comment,
    reviewRating: { "@type": "Rating", ratingValue: row.rating, bestRating: 5, worstRating: 1 },
  }));
  const images = productImageUrls(product);
  return {
    "@context": "https://schema.org", "@type": "Product", "@id": `${productUrl(product,lang)}#product`,
    name: product.title, description: product.description || product.title, url: productUrl(product,lang),
    ...(images.length ? { image: images } : {}), sku: product.id, ...identifiers(product),
    ...(product.company?.name ? { brand: { "@type": "Brand", name: product.company.name } } : {}),
    ...(rows.length ? {aggregateRating: {
      "@type": "AggregateRating", ratingValue: Number(reviewAverage(rows)),
      reviewCount: rows.length, bestRating: 5, worstRating: 1,
    }} : {}),
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "EG",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 14,
      merchantReturnLink: "https://nourtecheg.com/shipping-returns.html",
    },
    ...(named.length ? { review: named } : {}),
    ...(hasPrice(product.price) ? { offers: {
      "@type": "Offer", url: productUrl(product,lang), priceCurrency: "EGP", price: Number(product.price),
      availability: available(product) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock", itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: "Nour Tech Egypt", url: `${SITE_URL}/` },
    }} : {}),
  };
}

function breadcrumbs(items) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map(([name, item], index) => ({ "@type": "ListItem", position: index + 1, name, item })) };
}

function injectSeoHead(html, { title, description, canonical, image, robots = "index, follow, max-image-preview:large", structuredData }) {
  // Replace, rather than duplicate, metadata already present in a page template.
  const cleaned = html.replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, "")
    .replace(/<meta\b(?=[^>]*(?:name|property)=["'](?:description|robots|og:title|og:description|og:url|og:image|twitter:card)["'])[^>]*>/gi, "");
  const tags = `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${escapeHtml(canonical)}" />
    <meta name="robots" content="${escapeHtml(robots)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(canonical)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl(image))}" />
    <meta name="twitter:card" content="summary_large_image" />
    ${structuredData ? `<script id="product-structured-data" type="application/ld+json">${serializeJson(structuredData)}</script>` : ""}`;
  return cleaned.replace(/<\/head>/i, () => `${tags}</head>`);
}

function bootstrap(html, data) {
  return html.replace("</body>", () => `<script id="catalog-data" type="application/json">${serializeJson(data)}</script></body>`);
}

function renderCards(products,lang="en") {
  if (!products.length) return '<p class="empty-state">No products matched. <a href="/category.html">Browse all products</a> or <a href="/contact.html">contact us</a>.</p>';
  return products.map((product) => `<article class="product-card">
    <div class="product-media"><img src="${escapeHtml(imageUrl(product.images?.[0]))}" alt="${escapeHtml(product.title)}" width="400" height="300" loading="lazy" decoding="async" /></div>
    <div class="product-body"><span class="product-category">${escapeHtml(product.company?.name || "Nour Tech")}</span>
    <h3 class="product-title"><a href="${escapeHtml(catalog.productPath(product,lang))}">${escapeHtml(product.cardTitle || product.title)}</a></h3>
    ${product.cardSpecs ? `<p class="product-summary" dir="auto">${escapeHtml(product.cardSpecs)}</p>` : ""}
    <strong class="product-price">${escapeHtml(priceLabel(product.price))}</strong>
    ${Number.isSafeInteger(product.views) ? `<span class="product-card-views">${productViewText(product.views)}</span>` : ""}
    <span class="product-card-action" aria-hidden="true">View product →</span></div></article>`).join("");
}

function renderProduct(product) {
  const specs = [...componentSpecs(product), ["Processor", product.cpu], ["Graphics", product.gpu], ["Memory", product.ram], ["Storage", product.storage], ["Display", product.display], ["Warranty", product.warranty > 0 ? `${product.warranty} year(s)` : "Contact us for warranty details"]];
  return `<div class="detail-gallery"><img class="server-product-image" src="${escapeHtml(imageUrl(product.images?.[0]))}" width="640" height="480" alt="${escapeHtml(product.title)}" fetchpriority="high" /></div>
    <div class="detail-copy"><nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="${catalog.url(product.type)}">${escapeHtml(catalog.heading(product.type))}</a></nav>
    <div class="detail-heading"><h1 class="detail-title">${escapeHtml(product.title)}</h1><p>${escapeHtml(product.description || "")}</p></div>
    <dl class="detail-specs server-specs">${specs.filter(([, value]) => value).map(([name, value]) => `<div><dt>${name}</dt><dd>${escapeHtml(value)}</dd></div>`).join("")}</dl></div>
    <aside class="panel detail-purchase"><p class="detail-price">${escapeHtml(priceLabel(product.price))}</p><a class="btn btn-primary" href="/contact.html">Ask about this product</a>
    ${Number.isSafeInteger(product.views) ? `<p class="field-hint" id="product-view-count">${productViewText(product.views)}</p>` : ""}
    <p>In stock. Delivery across Egypt. Our team confirms delivery details before dispatch.</p><p><a href="/shipping-returns.html">Delivery and return terms</a></p></aside>`;
}

function readCatalogFacets(params) {
  const price = (key) => {
    const value = params.get(key)?.trim();
    return value && Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : null;
  };
  return {
    search: (params.get("search") || "").trim().toLowerCase(),
    brands: params.getAll("brand").map((brand) => brand.trim()).filter(Boolean),
    specs: params.getAll("spec"),
    minPrice: price("minPrice"),
    maxPrice: price("maxPrice"),
  };
}

function filterCatalog(products, params) {
  const type = catalog.category(params.get("type"));
  const { search, brands, specs, minPrice, maxPrice } = readCatalogFacets(params);
  const filtered = products.filter((product) => {
    if (!catalog.matchesCategory(product.type, type)) return false;
    const text = [product.title, product.shortName, product.description, product.company?.name, product.type, catalog.heading(product.type), product.cardSpecs, product.cpu, product.gpu, product.ram, product.storage, product.display].filter(Boolean).join(" ").toLowerCase();
    if (search && !text.includes(search)) return false;
    if (brands.length && !brands.includes(String(product.company?.name || "Other").trim() || "Other")) return false;
    if (!catalog.matchesSpecFacets(product, specs)) return false;
    if (minPrice !== null && (!hasPrice(product.price) || Number(product.price) < minPrice)) return false;
    if (maxPrice !== null && (!hasPrice(product.price) || Number(product.price) > maxPrice)) return false;
    return true;
  });
  return catalog.sortLaptops(filtered, type === "laptop" ? params.get("sort") : undefined);
}

module.exports = { identifiers, available, renderReviews, SITE_URL, escapeHtml, serializeJson, productUrl, hasPrice, priceLabel, productViewText, imageUrl, productImageUrls, productFeedDescription, productSchema, breadcrumbs, injectSeoHead, bootstrap, renderCards, renderProduct, readCatalogFacets, filterCatalog };
