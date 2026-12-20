const API_BASE = "/api";
const state = {
  products: [],
  allProducts: [],
  companies: [],
};
let inventoryStatusEl = null;
let statusTimer = null;
const catalog = window.NourCatalog;

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPrice(price, currency = "EGP") {
  if (!Number.isFinite(Number(price)) || Number(price) <= 0) return "Contact for price";
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(price));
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
    const error = new Error(message || `Request failed with status ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.json();
}

function updateCartCount() {
  if (!window.Cart) return;
  const badge = document.getElementById("cart-count");
  if (!badge) return;
  badge.textContent = window.Cart.count();
}

function showInventoryStatus(message, type = "success") {
  if (!inventoryStatusEl) return;
  if (statusTimer) {
    clearTimeout(statusTimer);
  }
  inventoryStatusEl.innerHTML = `<div class="toast ${type === "error" ? "error" : ""}">${message}</div>`;
  statusTimer = window.setTimeout(() => {
    inventoryStatusEl.innerHTML = "";
  }, 3000);
}

function populateCompanyFilter(companies = []) {
  const select = document.getElementById("filter-company");
  if (!select) return;
  const current = select.value;
  select.innerHTML = `<option value="">Any brand</option>`;
  companies.forEach((company) => {
    const option = document.createElement("option");
    option.value = company.id;
    option.textContent = company.name;
    select.appendChild(option);
  });
  if (current && companies.find((company) => company.id === current)) {
    select.value = current;
  }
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
    window.location.href = url.toString();
  });
}

function groupProducts(products) {
  return products.reduce((acc, product) => {
    const type = product.type;
    if (!acc[type]) acc[type] = [];
    acc[type].push(product);
    return acc;
  }, {});
}

function createProductCard(product) {
  const card = document.createElement("article");
  card.className = "product-card rail-card";
  const typeLabel = catalog.heading(product.type);
  const brandLabel = product.company?.name || "Unassigned";
  const image = product.images?.[0] || "/data/nourtechsmall.png";
  const tileImage = window.NourImages?.tileThumbnailUrl(image) || image;
  const cardTitle = product.cardTitle || product.title;
  card.innerHTML = `
    <div class="product-media">
      <img src="${escapeHtml(tileImage)}" loading="lazy" decoding="async" alt="${escapeHtml(product.title)}" />
    </div>
    <div class="product-body">
      <span class="product-category">${escapeHtml(brandLabel)} • ${escapeHtml(typeLabel)}</span>
      <h3 class="product-title"><a href="${catalog.productPath(product)}">${escapeHtml(cardTitle)}</a></h3>
      ${product.cardSpecs ? `<p class="product-summary" dir="auto">${escapeHtml(product.cardSpecs)}</p>` : ""}
      <strong class="product-price">${escapeHtml(formatPrice(product.price, product.currency))}</strong>
      ${Number.isSafeInteger(product.views) ? `<span class="product-card-views">Views · ${product.views.toLocaleString("en-EG")}</span>` : ""}
      <span class="product-card-action">View product</span>
    </div>
  `;
  window.NourImages?.setTileImage(card.querySelector("img"), image);
  const detailUrl = `${catalog.productPath(product)}`;
  card.dataset.href = detailUrl;
  window.ntCard?.(card, product);
  return card;
}

function renderCategoryTiles(products) {
  const rack = document.querySelector(".nt-rack");
  if (!rack) return;
  const tiles = rack.querySelector("#category-tiles");
  const toggle = rack.querySelector("button");
  const order = ["laptop", "gpu", "cpu", "monitor", "storage", "ram", "hdd", "motherboard", "power", "desktop", "printer", "accessory"];
  const available = new Set(products.map(product => product.type));
  const links = order.filter(type => available.has(type)).map(type => {
    const link = document.createElement("a");
    link.href = catalog.url(type);
    link.dataset.type = type;
    const image = new Image(512, 512);
    image.alt = "";
    image.src = `/categories/${type}.webp`;
    link.append(image, catalog.heading(type));
    return link;
  });
  tiles.replaceChildren(...links);
  rack.hidden = !links.length;

  const extra = links.slice(6);
  toggle.hidden = !extra.length;
  const [showAll, showFewer] = toggle.querySelectorAll("span");
  function setExpanded(expanded) {
    toggle.setAttribute("aria-expanded", String(expanded));
    showAll.hidden = expanded;
    showFewer.hidden = !expanded;
    extra.forEach(link => { link.hidden = !expanded; });
  }
  setExpanded(false);
  toggle.onclick = () => setExpanded(toggle.getAttribute("aria-expanded") !== "true");
}

function setYear() {
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
}

async function loadInventory(params = {}) {
  const url = new URL(`${API_BASE}/products`, window.location.origin);
  url.searchParams.set("view", "card");
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value != null) {
      url.searchParams.set(key, value);
    }
  });
  return fetchJSON(url.toString());
}

async function loadCompanies() {
  return fetchJSON(`${API_BASE}/companies`);
}

function toggleEmptyState(hasResults) {
  const empty = document.getElementById("empty");
  if (!empty) return;
  empty.hidden = hasResults;
}

function renderProducts(products) {
  state.products = products;
  const results = document.getElementById("results");
  results.innerHTML = "";
  if (!products.length) {
    toggleEmptyState(false);
    return;
  }
  toggleEmptyState(true);
  const fragment = document.createDocumentFragment();
  const grouped = groupProducts(products);
  const categoryOrder = Object.keys(catalog.labels).filter((type) => grouped[type]?.length);
  categoryOrder.forEach((type) => {
    const items = catalog.sortLaptops(grouped[type] || []);
    const section = document.createElement("section");
    section.className = `catalog-section store-product-section store-product-section-${type}`;
    section.innerHTML = `
      <div class="catalog-heading">
        <div>
          <h2>${escapeHtml(catalog.heading(type))}</h2>
        </div>
        <a class="store-view-all" href="${catalog.url(type)}">View all ${items.length}</a>
      </div>
      <div class="store-product-grid"></div>
    `;
    const grid = section.querySelector(".store-product-grid");
    items.slice(0, 4).forEach((product) => grid.appendChild(createProductCard(product)));
    fragment.appendChild(section);
  });
  results.appendChild(fragment);
}

async function init() {
  setYear();
  inventoryStatusEl = document.getElementById("inventory-status");
  updateCartCount();
  setupHeaderSearch();
  try {
    const initial = document.getElementById("catalog-data");
    const inventory = initial ? JSON.parse(initial.textContent) : await loadInventory();
    state.allProducts = (inventory || []).filter((product) => catalog.type(product.type));
    renderCategoryTiles(state.allProducts);
    renderProducts(state.allProducts);
  } catch (error) {
    console.error(error);
    showInventoryStatus("Could not load inventory right now.", "error");
    const results = document.getElementById("results");
    if (!results.querySelector(".product-card")) results.innerHTML = `<div class="toast error">Inventory isn't loading yet. Please try again shortly.</div>`;
    toggleEmptyState(true);
  }
}

document.addEventListener("DOMContentLoaded", init);
