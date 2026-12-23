// The one product card used by server-rendered pages and by the catalog filters.
(function () {
  const node = typeof module === "object" && module.exports;
  const catalog = node ? require("./catalog-categories") : window.NourCatalog;
  const PLACEHOLDER = "/data/nourtechsmall.png";
  const STORAGE_MARKER = "/storage/v1/object/public/";
  const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const hasPrice = (value) => value !== null && value !== undefined && String(value).trim() !== "" && Number.isFinite(Number(value)) && Number(value) > 0;
  const priceLabel = (value) => hasPrice(value)
    ? new Intl.NumberFormat("en-EG", { style: "currency", currency: "EGP", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(value))
    : "Contact for price";

  function warrantyLabel(years, lang = "en") {
    const count = Number(years);
    if (!(count > 0)) return "";
    if (lang !== "ar") return `${count} yr warranty`;
    return count === 1 ? "ضمان سنة" : count === 2 ? "ضمان سنتين" : `ضمان ${count} سنين`;
  }

  // Listing photos in storage have a small WebP copy beside them.
  function thumbnail(source) {
    if (typeof source !== "string") return source;
    const marker = source.indexOf(STORAGE_MARKER);
    if (marker === -1) return source;
    const [path] = source.slice(marker + STORAGE_MARKER.length).split(/[?#]/);
    const slash = path.indexOf("/");
    const file = path.slice(slash + 1);
    if (slash === -1 || !file || file.startsWith("thumbnails/")) return source;
    const dot = file.lastIndexOf(".");
    const name = dot > file.lastIndexOf("/") ? file.slice(0, dot) : file;
    return source.slice(0, marker) + STORAGE_MARKER + path.slice(0, slash) + "/thumbnails/" + name + ".webp";
  }

  function render(product, lang = "en", { image = product.images?.[0] || PLACEHOLDER } = {}) {
    const ar = lang === "ar";
    const small = thumbnail(image);
    const warranty = warrantyLabel(product.warranty, lang);
    const views = Number.isSafeInteger(product.views) ? `<span class="product-card-views">Views · ${product.views.toLocaleString("en-EG")}</span>` : "";
    const available = product.available !== false;
    const action = !available
      ? '<span class="stock-out">Out of stock</span>'
      : hasPrice(product.price)
        ? `<button type="button" class="card-add" data-card-add="${esc(product.id)}">Add to Cart</button>`
        : "";
    return `<article class="product-card${available ? "" : " is-unavailable"}">
    <div class="product-media"><img src="${esc(small)}"${small === image ? "" : ` data-full="${esc(image)}"`} alt="${esc(product.title)}" width="400" height="300" loading="lazy" decoding="async" /></div>
    <button type="button" class="card-compare" data-compare="${esc(product.id)}" aria-pressed="false" aria-label="${ar ? "قارن" : "Compare"}" title="${ar ? "قارن" : "Compare"}" data-i18n-ignore><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5H4v14h5.5M14.5 5H20v14h-5.5M12 2.5v19"/></svg></button>
    <div class="product-body"><span class="product-category">${esc(product.company?.name || "Nour Tech")}</span>
    <h3 class="product-title"><a href="${esc(catalog.productPath(product, lang))}">${esc(product.cardTitle || product.title)}</a></h3>
    ${product.cardSpecs ? `<p class="product-summary" dir="auto">${esc(product.cardSpecs)}</p>` : ""}
    <strong class="product-price">${esc(priceLabel(product.price))}</strong>
    <div class="product-meta">${warranty ? `<span class="nt-warranty" data-i18n-ignore>${warranty}</span>` : ""}${views}</div>
    ${action}</div></article>`;
  }

  const api = { esc, hasPrice, priceLabel, warrantyLabel, thumbnail, render };
  if (node) module.exports = api;
  else window.NourCard = api;
})();
