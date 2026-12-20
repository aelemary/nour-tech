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

function setMerchandisingImages(products) {
  const rack = document.querySelector(".nt-rack");
  if (!rack) return;
  const types = ["laptop", "gpu", "monitor", "storage", "hdd", "ram", "cpu", "motherboard", "power", "desktop", "printer", "accessory"];
  for (const type of types) {
    const items = products.filter(item => item.type === type);
    if (!items.length) continue;
    const link = document.createElement("a");
    link.href = catalog.url(type);
    const symbols = {
      laptop: "M5 16V5h14v11M2 16h20l-2 3H4z",
      gpu: "M2 5v14m0-12h20v10H2m4 0v2h9v-2M5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m9 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
      monitor: "M2 4h20v13H2zM12 17v4m-5 0h10",
      storage: "M2 8h20v8H2zM6 11v2m4-2v2m4-2v2m5-5v8",
      hdd: "M5 2h14v20H5zM8 10a4 4 0 1 0 8 0 4 4 0 1 0-8 0m8 4-4-4m-4 8h3",
      ram: "M2 7h20v9H2zM5 10v3m4-3v3m5-3v3m5-3v3M5 18h14",
      cpu: "M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3M19 8h3m-3 4h3m-3 4h3",
      motherboard: "M3 2h18v20H3zM6 5h6v6H6zM15 5v7m3-7v7M6 15h12M6 18h7m4 0h1",
      desktop: "M2 5h12v11H2zM8 16v4m-4 0h8M17 3h5v17h-5zM17 8h5M19.5 16v.5",
      printer: "M6 8V3h12v5M6 17H2v-7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v7h-4M6 14h12v7H6zM17 11h1M9 17.5h6"
    };
    const icon = document.createElementNS("http://www.w3.org/2000/svg","svg");
    icon.setAttribute("viewBox","0 0 24 24");
    icon.setAttribute("aria-hidden","true");
    const path = document.createElementNS(icon.namespaceURI,"path");
    path.setAttribute("d", symbols[type] || "M4 4h16v16H4zM9 9h6v6H9z");
    icon.append(path);
    link.append(icon);
    const label = document.createElement("span");
    label.textContent = catalog.heading(type);
    link.append(label);
    rack.append(link);
  }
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
    setMerchandisingImages(state.allProducts);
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
