const API_BASE = "/api";

const state = {
  products: [],
  companies: [],
};

const catalog = window.NourCatalog;

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setMetaContent(selector, content) {
  const element = document.querySelector(selector);
  if (element) element.setAttribute("content", content);
}

function updateCategorySeo(filters) {
  if(document.documentElement.dataset.locale) return;
  const category = filters.category;
  const { title, description } = catalog.page(category);
  const canonicalUrl = new URL(catalog.url(category), "https://nourtecheg.com");
  const hasFacet = Boolean(filters.search || filters.brands.length || filters.specs.length || filters.minPrice || filters.maxPrice);
  const emptyCategory = category && !state.products.some((product) => catalog.matchesCategory(product.type, category));
  document.title = title;
  setMetaContent('meta[name="description"]', description);
  setMetaContent('meta[property="og:title"]', document.title);
  setMetaContent('meta[property="og:description"]', description);
  setMetaContent('meta[property="og:url"]', canonicalUrl.href);
  let canonical = document.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement("link");
    canonical.rel = "canonical";
    document.head.appendChild(canonical);
  }
  canonical.href = canonicalUrl.href;
  let robots = document.querySelector('meta[name="robots"]');
  if (hasFacet || emptyCategory) {
    if (!robots) {
      robots = document.createElement("meta");
      robots.name = "robots";
      document.head.appendChild(robots);
    }
    robots.content = "noindex, follow";
  } else if (robots) {
    robots.content = "index, follow, max-image-preview:large";
  }
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, { credentials: "include", ...options });
  if (!res.ok) {
    const text = await res.text();
    let message = text;
    try {
      const data = JSON.parse(text);
      if (data && data.error) message = data.error;
    } catch (error) {
      // ignore parse errors
    }
    const err = new Error(message || `Request failed with status ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

function setYear() {
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();
}

function updateCartCount() {
  if (!window.Cart) return;
  const badge = document.getElementById("cart-count");
  if (badge) badge.textContent = window.Cart.count();
}

function setupHeaderSearch() {
  const form = document.getElementById("header-search");
  if (!form) return;
  form.dataset.searchBound = "true";
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const search = String(new FormData(form).get("search") || "").trim();
    const url = new URL(catalog.url(""), window.location.origin);

    if (search) url.searchParams.set("search", search);
    else url.searchParams.delete("search");
    window.location.href = `${url.pathname}${url.search}`;
  });
}

function readFilters() {
  const params = new URLSearchParams(window.location.search);
  const type = String(document.documentElement.dataset.category ?? params.get("type") ?? "").toLowerCase();
  const price = (key) => {
    const value = params.get(key)?.trim();
    return value && Number.isFinite(Number(value)) && Number(value) >= 0 ? value : "";
  };
  return {
    category: catalog.category(type),
    search: String(params.get("search") || "").trim(),
    brands: params.getAll("brand").map((brand) => brand.trim()).filter(Boolean),
    specs: params.getAll("spec"),
    sort: params.get("sort") === "price-asc" ? "price-asc" : "price-desc",
    minPrice: price("minPrice"),
    maxPrice: price("maxPrice"),
  };
}

function matchesPriceRange(product, minimum, maximum) {
  if (!minimum && !maximum) return true;
  const price = Number(product.price);
  if (!Number.isFinite(price) || price <= 0) return false;
  return (!minimum || price >= Number(minimum)) && (!maximum || price <= Number(maximum));
}

function productBrand(product) {
  return String(product.company?.name || "Other").trim() || "Other";
}

function filterProducts(products, filters) {
  const search = filters.search || "";
  return products.filter((product) => {
    const type = String(product.type || "").toLowerCase();
    if (!catalog.matchesCategory(type, filters.category)) return false;
    if (!catalog.matchesSearch(product, search)) return false;
    if (filters.brands.length && !filters.brands.includes(productBrand(product))) return false;
    if (!matchesPriceRange(product, filters.minPrice, filters.maxPrice)) return false;
    if (!catalog.matchesSpecFacets(product, filters.specs)) return false;
    return true;
  });
}

function formatPrice(price, currency = "EGP") {
  if (price == null || !Number.isFinite(Number(price)) || Number(price) < 0) return "Contact for price";
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(price));
}

function categoryPriceBounds(filters) {
  const prices = state.products
    .filter((product) => catalog.matchesCategory(product.type, filters.category))
    .map((product) => Number(product.price))
    .filter(Number.isFinite);
  const lowest = prices.length ? Math.floor(Math.min(...prices) / 5000) * 5000 : 0;
  const highest = prices.length ? Math.ceil(Math.max(...prices) / 5000) * 5000 : 200000;
  return { minimum: Math.max(lowest, 0), maximum: Math.max(highest, 5000) };
}

function updatePriceRangeDisplay() {
  const minRange = document.getElementById("filter-price-min");
  const maxRange = document.getElementById("filter-price-max");
  const track = document.getElementById("price-range-track");
  const label = document.getElementById("price-range-label");
  if (!minRange || !maxRange || !track || !label) return;
  const minimum = Number(minRange.min);
  const maximum = Number(maxRange.max);
  const low = Number(minRange.value);
  const high = Number(maxRange.value);
  const start = ((low - minimum) / (maximum - minimum || 1)) * 100;
  const end = ((high - minimum) / (maximum - minimum || 1)) * 100;
  const isRtl = document.documentElement.dir === "rtl";
  // Range inputs run from right to left in Arabic, so mirror only the visual fill.
  track.style.setProperty("--range-start", `${isRtl ? 100 - end : start}%`);
  track.style.setProperty("--range-end", `${isRtl ? 100 - start : end}%`);
  const anyRange = low <= minimum && high >= maximum;
  label.textContent = anyRange ? "Any budget" : `${formatPrice(low)} – ${formatPrice(high)}`;
  const minValue = document.getElementById("price-min-value");
  const maxValue = document.getElementById("price-max-value");
  if (minValue) minValue.textContent = formatPrice(low);
  if (maxValue) maxValue.textContent = high >= maximum ? "Any price" : formatPrice(high);
}

// Self-hosted manufacturer marks. Aliases retain their original catalog names.
const brandLogos = new Map([
  ["acer", "acer.svg"], ["adata", "adata.webp"], ["addlink", "addlink.webp"],
  ["amd", "amd.svg"], ["amd radeon", "amd.svg"], ["apacer", "apacer.webp"],
  ["asus", "asus.svg"], ["crucial", "crucial.webp"], ["dell", "dell.svg"],
  ["hiksemi", "hiksemi.webp"], ["hp", "hp.svg"], ["intel", "intel.svg"],
  ["kingston", "kingstontechnology.svg"], ["kingston technology", "kingstontechnology.svg"],
  ["lenovo", "lenovo.svg"], ["lexar", "lexar.webp"], ["msi", "msi.svg"],
  ["nvidia", "nvidia.svg"], ["nvidia geforce", "nvidia.svg"], ["ramos", "ramos.webp"],
  ["razer", "razer.svg"], ["samsung", "samsung.svg"], ["sandisk", "sandisk.webp"],
  ["timetec", "timetec.webp"], ["transcend", "transcend.webp"], ["twinmos", "twinmos.webp"],
  ["western digital", "westerndigital.webp"], ["wd", "westerndigital.webp"],
]);
const wordmarkBrands = new Set([
  "acer", "adata", "amd", "apacer", "asus", "crucial", "dell", "hiksemi", "hp",
  "intel", "lenovo", "lexar", "ramos", "samsung", "sandisk", "transcend",
]);

function populateBrandFilters(products, filters) {
  const container = document.getElementById("filter-brands");
  if (!container) return;
  const available = Array.from(new Set(products.map(productBrand))).sort((a, b) => a.localeCompare(b));
  container.innerHTML = "";
  available.forEach((brand) => {
    const label = document.createElement("label");
    label.className = "model-option brand-option";
    label.title = brand;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "brand";
    input.value = brand;
    input.checked = filters.brands.includes(brand);
    const identity = document.createElement("span");
    identity.className = "brand-option-identity";
    const text = document.createElement("span");
    text.className = "brand-option-name";
    text.textContent = brand;
    const key = brand.trim().toLowerCase();
    const logo = brandLogos.get(key);
    if (logo) {
      const image = document.createElement("img");
      image.className = "brand-option-logo";
      image.alt = "";
      image.src = `/brands/${logo}`;
      if (key === "addlink") image.classList.add("brand-option-logo-inverse");
      image.addEventListener("error", () => {
        image.remove();
        text.classList.remove("brand-wordmark-name");
      }, { once: true });
      if (wordmarkBrands.has(key)) text.classList.add("brand-wordmark-name");
      identity.append(image);
    }
    identity.append(text);
    label.append(input, identity);
    container.appendChild(label);
  });
}

function populateSpecFilters(products, filters) {
  const root = document.getElementById("filter-specs");
  if (!root) return;
  root.replaceChildren();
  if (!filters.category) return;
  const values = new Map();
  for (const product of products) {
    for (const [key, value] of Object.entries(product.facets || catalog.specFacets(product))) {
      if (!catalog.facetLabels[key]) continue;
      if (!values.has(key)) values.set(key, new Set());
      values.get(key).add(value);
    }
  }
  for (const [key, label] of Object.entries(catalog.facetLabels)) {
    const options = values.get(key);
    if (!options?.size) continue;
    const fieldset = document.createElement("fieldset");
    fieldset.className = "model-filter";
    const legend = document.createElement("legend");
    legend.textContent = label;
    const list = document.createElement("div");
    list.className = "model-options";
    for (const value of Array.from(options).sort((a,b) => a.localeCompare(b, undefined, {numeric:true}))) {
      const option = document.createElement("label");
      option.className = "model-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "spec";
      input.value = key + ":" + value;
      input.checked = filters.specs.includes(input.value);
      const span = document.createElement("span");
      span.textContent = value;
      option.append(input, span);
      list.append(option);
    }
    fieldset.append(legend,list);
    root.append(fieldset);
  }
}

function syncFilterControls(filters) {
  const minRange = document.getElementById("filter-price-min");
  const maxRange = document.getElementById("filter-price-max");
  if (!minRange || !maxRange) return;
  const bounds = categoryPriceBounds(filters);
  const selectedMin = Number(filters.minPrice);
  const selectedMax = Number(filters.maxPrice);
  const low = Number.isFinite(selectedMin) && filters.minPrice ? selectedMin : bounds.minimum;
  const high = Number.isFinite(selectedMax) && filters.maxPrice ? selectedMax : bounds.maximum;
  minRange.min = maxRange.min = String(bounds.minimum);
  minRange.max = maxRange.max = String(bounds.maximum);
  minRange.value = String(Math.min(low, high));
  maxRange.value = String(Math.max(low, high));
  updatePriceRangeDisplay();
}

function updateFilterUrl(updates = {}, brands = [], specs = []) {
  const url = new URL(window.location.href);
  Object.entries(updates).forEach(([key, value]) => {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  });
  url.searchParams.delete("model");
  url.searchParams.delete("brand");
  brands.forEach((brand) => url.searchParams.append("brand", brand));
  url.searchParams.delete("spec");
  specs.forEach((spec) => url.searchParams.append("spec", spec));
  window.history.replaceState({}, "", `${url.pathname}${url.search}`);
}

function setupFilters() {
  const form = document.getElementById("catalog-filters");
  if (!form) return;
  const sort = document.getElementById("laptop-sort");
  if (sort && readFilters().category === "laptop") {
    sort.closest("label").hidden = false;
    sort.value = readFilters().sort;
    sort.addEventListener("change", () => {
      const url = new URL(window.location.href);
      if (sort.value === "price-asc") url.searchParams.set("sort", "price-asc");
      else url.searchParams.delete("sort");
      window.history.replaceState({}, "", url.pathname + url.search);
      renderProducts();
    });
  }
  const minRange = document.getElementById("filter-price-min");
  const maxRange = document.getElementById("filter-price-max");
  [minRange, maxRange].filter(Boolean).forEach((range) => {
    range.addEventListener("input", () => {
      const step = Number(range.step || 1);
      if (range === minRange && Number(minRange.value) > Number(maxRange.value) - step) minRange.value = String(Number(maxRange.value) - step);
      if (range === maxRange && Number(maxRange.value) < Number(minRange.value) + step) maxRange.value = String(Number(minRange.value) + step);
      updatePriceRangeDisplay();
    });
  });
  form.addEventListener("change", () => {
    const bounds = categoryPriceBounds(readFilters());
    const brands = Array.from(form.querySelectorAll('input[name="brand"]:checked'), (input) => input.value);
    const low = Number(minRange.value);
    const high = Number(maxRange.value);
    updateFilterUrl({
      minPrice: low > bounds.minimum ? low : "",
      maxPrice: high < bounds.maximum ? high : "",
      price: "",
      cpu: "",
      laptopGpu: "",
      ram: "",
      gpuFamily: "",
      vram: "",
    }, brands, Array.from(form.querySelectorAll('input[name="spec"]:checked'), input => input.value));
    const filters = readFilters();
    updateCategorySeo(filters);
    syncFilterControls(filters);
    renderProducts();
  });
  document.getElementById("clear-filters")?.addEventListener("click", () => {
    updateFilterUrl({ minPrice: "", maxPrice: "", price: "", cpu: "", laptopGpu: "", ram: "", gpuFamily: "", vram: "" });
    const filters = readFilters();
    updateCategorySeo(filters);
    populateBrandFilters(state.products.filter((product) => catalog.matchesCategory(product.type, filters.category)), filters);
    populateSpecFilters(state.products.filter(product => catalog.matchesCategory(product.type, filters.category)), filters);
    syncFilterControls(filters);
    renderProducts();
  });
}

function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card";
  const typeLabel = catalog.heading(product.type);
  const brandLabel = product.company?.name || "Unassigned";
  const image = product.images?.[0] || "/data/nourtechsmall.png";
  const tileImage = window.NourImages?.tileThumbnailUrl(image) || image;
  const cardTitle = product.cardTitle || product.title;
  const priceLabel = Number(product.price) > 0 ? formatPrice(product.price, product.currency) : "Contact for price";
  card.innerHTML = `
    <div class="product-media">
      <img src="${escapeHtml(tileImage)}" loading="lazy" decoding="async" alt="${escapeHtml(product.title)}" />
    </div>
    <div class="product-body">
      <span class="product-category">${escapeHtml(brandLabel)} • ${escapeHtml(typeLabel)}</span>
      <h3 class="product-title"><a href="${catalog.productPath(product)}">${escapeHtml(cardTitle)}</a></h3>
      ${product.cardSpecs ? `<p class="product-summary" dir="auto">${escapeHtml(product.cardSpecs)}</p>` : ""}
      <strong class="product-price">${escapeHtml(priceLabel)}</strong>
      ${Number.isSafeInteger(product.views) ? `<span class="product-card-views">Views · ${product.views.toLocaleString("en-EG")}</span>` : ""}
      <span class="product-card-action">View product</span>
    </div>
  `;
  window.NourImages?.setTileImage(card.querySelector("img"), image);
  window.ntCard?.(card, product);
  return card;
}

function updateHead(filters, count) {
  const title = document.getElementById("category-title");
  const subtitle = document.getElementById("category-subtitle");
  const resultCount = document.getElementById("result-count");
  const resultContext = document.getElementById("result-context");
  if (title && !document.documentElement.dataset.locale) title.textContent = catalog.page(filters.category).heading;
  if (subtitle && !document.documentElement.dataset.locale) {
    subtitle.textContent = filters.category === "laptop"
      ? "Compare genuine laptops for gaming, work, study, and everyday performance."
      : filters.category === "gpu"
        ? "Compare GPUs for gaming, streaming, editing, and creative work."
        : "Compare brands, specifications, and prices in EGP.";
  }
  if (resultCount) resultCount.textContent = `${count} product${count === 1 ? "" : "s"}`;
  const activeFilters = filters.brands.length + filters.specs.length + [filters.minPrice, filters.maxPrice].filter(Boolean).length;
  if (resultContext) {
    resultContext.textContent = [
      filters.search ? `Search: "${filters.search}"` : "",
      activeFilters ? `${activeFilters} filter${activeFilters === 1 ? "" : "s"} applied` : "",
    ].filter(Boolean).join(" • ");
  }
  const filterCount = document.getElementById("active-filter-count");
  if (filterCount) filterCount.textContent = activeFilters ? `${activeFilters} active` : "All products";
  updateCategorySeo(filters);
}

function renderProducts(trackSearch=false) {
  const results = document.getElementById("category-results");
  const empty = document.getElementById("category-empty");
  if (!results) return;
  const filters = readFilters();
  const filtered = catalog.sortLaptops(filterProducts(state.products, filters), filters.category === "laptop" ? filters.sort : undefined);
  results.innerHTML = "";
  if (!filtered.length) {
    if (empty) empty.hidden = false;
  } else {
    if (empty) empty.hidden = true;
    const fragment = document.createDocumentFragment();
    filtered.forEach((product) => fragment.appendChild(createProductCard(product)));
    results.appendChild(fragment);
  }
  updateHead(filters, filtered.length);
  if(trackSearch===true) window.ntStats?.search(filters.search,filtered.length);
}

function applyInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const search = params.get("search") || "";
  const headerInput = document.querySelector("#header-search input[name='search']");
  if (headerInput && search) headerInput.value = search;
}

async function init() {
  setYear();
  updateCartCount();
  setupHeaderSearch();
  const filterDisclosure = document.querySelector(".filter-disclosure");
  if (filterDisclosure) {
    const mobile = window.matchMedia("(max-width: 760px)");
    const setFilterLayout = () => { filterDisclosure.open = !mobile.matches; };
    setFilterLayout();
    mobile.addEventListener("change", setFilterLayout);
  }
  try {
    const initial = document.getElementById("catalog-data");
    const products = initial ? JSON.parse(initial.textContent) : await fetchJSON(`${API_BASE}/products?view=card`);
    state.products = (products || []).filter((product) => catalog.type(product.type));
    applyInitialParams();
    const filters = readFilters();
    populateBrandFilters(
      state.products.filter((product) => catalog.matchesCategory(product.type, filters.category)),
      filters
    );
    populateSpecFilters(state.products.filter(product => catalog.matchesCategory(product.type, filters.category)), filters);
    syncFilterControls(filters);
    setupFilters();
    renderProducts(true);
  } catch (error) {
    console.error(error);
    const results = document.getElementById("category-results");
    if (results && !results.querySelector(".product-card")) results.innerHTML = `<div class="toast error">Could not load catalog data.</div>`;
  }
}

document.addEventListener("DOMContentLoaded", init);
document.addEventListener("nour:languagechange", updatePriceRangeDisplay);
