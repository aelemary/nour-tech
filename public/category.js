const state = {
  products: [],
};

const catalog = window.NourCatalog;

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
    sort: catalog.sorts.includes(params.get("sort")) ? params.get("sort") : document.getElementById("catalog-sort").dataset.defaultSort,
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

const formatPrice = (price) => `EGP ${Number(price).toLocaleString("en-US")}`;

function categoryPriceBounds(filters) {
  const prices = candidates(filters).map((product) => Number(product.price)).filter((price) => price > 0);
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
    const logo = catalog.brandLogo(brand);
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
  const sort = document.getElementById("catalog-sort");
  sort.value = readFilters().sort;
  sort.addEventListener("change", () => {
    const url = new URL(window.location.href);
    if (sort.value === sort.dataset.defaultSort) url.searchParams.delete("sort");
    else url.searchParams.set("sort", sort.value);
    window.history.replaceState({}, "", url.pathname + url.search);
    visible = PAGE_SIZE;
    renderProducts();
  });
  document.getElementById("show-more").addEventListener("click", () => {
    const first = visible;
    visible += PAGE_SIZE;
    renderProducts();
    document.querySelectorAll("#category-results .product-title a")[first]?.focus({ preventScroll: true });
  });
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
    syncFilterControls(filters);
    visible = PAGE_SIZE;
    renderProducts();
  });
  document.getElementById("clear-filters")?.addEventListener("click", () => {
    updateFilterUrl({ minPrice: "", maxPrice: "", price: "", cpu: "", laptopGpu: "", ram: "", gpuFamily: "", vram: "" });
    const filters = readFilters();
    populateBrandFilters(candidates(filters), filters);
    populateSpecFilters(candidates(filters), filters);
    syncFilterControls(filters);
    renderProducts();
  });
}

// Products in this category that match the search, before any filter is applied.
function candidates(filters) {
  return state.products.filter((product) => catalog.matchesCategory(product.type, filters.category) && catalog.matchesSearch(product, filters.search));
}

const PAGE_SIZE = 24;
let visible = PAGE_SIZE;
const arabic = document.documentElement.dir === "rtl";
const tr = (en, ar) => (arabic ? ar : en);
const cards = (products) => products.map((product) => window.NourCard.render(product, arabic ? "ar" : "en")).join("");

function updateHead(filters, count) {
  if (filters.search) {
    const title = document.getElementById("category-title");
    title.dataset.i18nIgnore = "";
    title.textContent = tr(`Results for “${filters.search}”`, `نتايج البحث عن “${filters.search}”`);
    document.getElementById("category-subtitle").hidden = true;
  }
  const activeFilters = filters.brands.length + filters.specs.length + [filters.minPrice, filters.maxPrice].filter(Boolean).length;
  document.getElementById("result-count").textContent = `${count} product${count === 1 ? "" : "s"}`;
  document.getElementById("result-context").textContent = activeFilters ? `${activeFilters} filter${activeFilters === 1 ? "" : "s"} applied` : "";
  document.getElementById("active-filter-count").textContent = activeFilters ? `${activeFilters} active` : "";
  document.getElementById("clear-filters").disabled = !activeFilters;
}

// A search or filter with no match still offers a way forward.
function renderEmpty(filters) {
  const empty = document.getElementById("category-empty");
  const { esc } = window.NourCard;
  const nothingFound = !candidates(filters).length;
  const others = catalog.sortProducts(state.products).slice(0, 4);
  empty.dataset.i18nIgnore = "";
  empty.innerHTML = nothingFound && filters.search
    ? `<strong>${tr(`We don’t have a match for “${esc(filters.search)}”`, `ملقيناش حاجة باسم “${esc(filters.search)}”`)}</strong>
      <p>${tr("Try a shorter name or a model number, or ask us to check for you.", "جرّب اسم أقصر أو رقم الموديل، أو كلمنا ندوّر لك.")}</p>
      <div class="btn-row"><a class="btn btn-primary" href="/contact.html" data-whatsapp-link data-whatsapp-text="${esc(tr(`Hello, do you have: ${filters.search}`, `السلام عليكم، عندكم: ${filters.search}`))}" target="_blank" rel="noopener noreferrer">${tr("Ask on WhatsApp", "اسأل على واتساب")}</a><a class="btn btn-outline" href="${catalog.url("")}">${tr("Browse all products", "شوف كل المنتجات")}</a></div>
      ${others.length ? `<h3>${tr("You could look at these", "ممكن يعجبك")}</h3><div class="catalog-grid category-results-grid">${cards(others)}</div>` : ""}`
    : `<strong>${tr("Nothing fits all of these filters", "مفيش منتج يطابق كل الفلاتر دي")}</strong><p>${tr("Remove one filter, or clear them all.", "شيل فلتر، أو امسحهم كلهم.")}</p>`;
  window.NourContact?.apply(empty);
}

function renderProducts(trackSearch = false) {
  const results = document.getElementById("category-results");
  const empty = document.getElementById("category-empty");
  const more = document.getElementById("show-more");
  const filters = readFilters();
  const filtered = catalog.sortProducts(filterProducts(state.products, filters), filters.sort);
  results.innerHTML = cards(filtered.slice(0, visible));
  results.hidden = !filtered.length;
  empty.hidden = filtered.length > 0;
  if (!filtered.length) renderEmpty(filters);
  const left = filtered.length - visible;
  more.hidden = left <= 0;
  more.dataset.i18nIgnore = "";
  more.textContent = tr(`Show ${Math.min(left, PAGE_SIZE)} more`, `اعرض ${Math.min(left, PAGE_SIZE)} كمان`);
  updateHead(filters, filtered.length);
  window.NourCompare?.refresh();
  if (trackSearch === true) window.ntStats?.search(filters.search, filtered.length);
}

function applyInitialParams() {
  const params = new URLSearchParams(window.location.search);
  const search = params.get("search") || "";
  const headerInput = document.querySelector("#header-search input[name='search']");
  if (headerInput && search) headerInput.value = search;
}

async function init() {
  const filterDisclosure = document.querySelector(".filter-disclosure");
  if (filterDisclosure) {
    const mobile = window.matchMedia("(max-width: 860px)");
    const setFilterLayout = () => { filterDisclosure.open = !mobile.matches; };
    setFilterLayout();
    mobile.addEventListener("change", setFilterLayout);
  }
  try {
    const initial = document.getElementById("catalog-data");
    const products = initial ? JSON.parse(initial.textContent) : [];
    state.products = (products || []).filter((product) => catalog.type(product.type));
    applyInitialParams();
    const filters = readFilters();
    populateBrandFilters(
      candidates(filters),
      filters
    );
    populateSpecFilters(candidates(filters), filters);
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
