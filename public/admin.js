const API_BASE = "/api";

const state = {
  companies: [],
  products: [],
  orders: [],
  orderFilter: "",
  users: [],
  userSearch: "",
};
let bootstrapped = false;
let editingProductId = null;
let originalListing = null;
const adminViews = { analytics: "Analytics", catalog: "Inventory", brands: "Brands", orders: "Orders", users: "Users" };

function productEditor() {
  return document.getElementById("product-editor");
}

function redirectToLogin() {
  const target = `/login.html?next=${encodeURIComponent("/admin.html")}`;
  window.location.replace(target);
}

function handleAuthChange(user) {
  if (!user) {
    showStatus("admin-status", "Please sign in as an admin to access the dashboard.", "error");
    redirectToLogin();
    return;
  }
  if (user.role !== "admin") {
    showStatus("admin-status", "Admin access only.", "error");
    window.setTimeout(() => {
      window.location.replace("/");
    }, 1200);
    return;
  }
  const identity = document.getElementById("admin-identity");
  identity.textContent = user.fullName || user.username || "Admin";
  identity.hidden = false;
  if (!bootstrapped) {
    bootstrapped = true;
    bootstrap();
  } else {
    // refresh data when admin context changes (e.g., login without reload)
    loadOrders(state.orderFilter);
    refreshUsers({ quiet: true });
  }
}
const statusTimers = new Map();
const MAX_SOURCE_UPLOAD_SIZE = 25 * 1024 * 1024;
const MAX_UPLOAD_SIZE = 1.5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 1800;
const TARGET_IMAGE_SIZE = 900 * 1024;
const ORDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

function getStatusLabel(value) {
  const match = ORDER_STATUS_OPTIONS.find((option) => option.value === value);
  return match ? match.label : value;
}

async function fetchJSON(url, options = {}) {
  const response = await fetch(url, { credentials: "include", ...options });
  if (!response.ok) {
    const text = await response.text();
    let message = text;
    try {
      const data = JSON.parse(text);
      if (data && data.error) message = data.error;
    } catch (error) {
      // ignore parse errors
    }
    const err = new Error(message || `Request failed with status ${response.status}`);
    err.status = response.status;
    throw err;
  }
  return response.json();
}

function formatCurrency(amount, currency = "EGP") {
  if (amount == null || !Number.isFinite(Number(amount))) return "—";
  return new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showStatus(containerId, message, type = "success") {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (statusTimers.has(containerId)) {
    clearTimeout(statusTimers.get(containerId));
    statusTimers.delete(containerId);
  }
  container.replaceChildren();
  if (!message) return;
  const toast = document.createElement("div");
  toast.className = type === "error" ? "toast error" : "toast";
  toast.textContent = message;
  container.appendChild(toast);
  if (type !== "success") return;
  const timer = setTimeout(() => {
    container.innerHTML = "";
    statusTimers.delete(containerId);
  }, 4000);
  statusTimers.set(containerId, timer);
}

function parseImageList(value) {
  if (!value) return [];
  return value
    .split(/\r?\n|,\s*(?=https?:\/\/|\/)/i)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatManualSpecs(specsRaw) {
  if (!specsRaw || typeof specsRaw !== "object" || Array.isArray(specsRaw)) return "";
  const manual = specsRaw.manual;
  if (!manual || typeof manual !== "object" || Array.isArray(manual)) return "";
  return Object.entries(manual)
    .filter(([key, value]) => key && key !== "Availability" && value != null && String(value).trim() !== "")
    .map(([key, value]) => `${key}: ${String(value).trim()}`)
    .join(", ");
}

function validateManualSpecsFormat(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  const segments = raw
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((segment) => segment.trim())
    .filter(Boolean);
  for (const segment of segments) {
    const colonIndex = segment.indexOf(":");
    if (colonIndex === -1) {
      return `Invalid segment "${segment}". Use "Key: Value".`;
    }
    const key = segment.slice(0, colonIndex).trim();
    const specValue = segment.slice(colonIndex + 1).trim();
    if (!key || !specValue) {
      return `Invalid segment "${segment}". Use "Key: Value".`;
    }
  }
  return "";
}

function renderImagePreview(urls) {
  const preview = document.getElementById("image-preview");
  if (!preview) return;
  preview.innerHTML = "";
  if (!urls.length) {
    const hint = document.createElement("span");
    hint.className = "field-hint";
    hint.textContent = "No images attached yet.";
    preview.appendChild(hint);
    return;
  }
  const fragment = document.createDocumentFragment();
  urls.forEach((url) => {
    const wrapper = document.createElement("div");
    wrapper.className = "image-chip";
    const img = document.createElement("img");
    img.src = url;
    img.alt = "Product image";
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.removeImage = url;
    button.setAttribute("aria-label", "Remove image");
    button.textContent = "✕";
    wrapper.appendChild(img);
    wrapper.appendChild(button);
    fragment.appendChild(wrapper);
  });
  preview.appendChild(fragment);
}

function appendImageUrl(url) {
  const textarea = document.querySelector('#product-form textarea[name="images"]');
  if (!textarea) return;
  const existing = parseImageList(textarea.value);
  if (!existing.includes(url)) {
    existing.push(url);
    textarea.value = existing.join("\n");
  }
  renderImagePreview(existing);
}

function syncImagePreview() {
  const textarea = document.querySelector('#product-form textarea[name="images"]');
  if (!textarea) return;
  renderImagePreview(parseImageList(textarea.value));
}

function toggleCategoryFields(categoryValue) {
  const category = String(categoryValue || "").toLowerCase();
  document.querySelectorAll(".laptop-only").forEach((field) => {
    field.hidden = category && category !== "laptop";
  });
  const manualSpecs = document.querySelector('#product-form textarea[name="manualSpecs"]');
  const examples = {
    hdd: 'Capacity: 4 TB, Interface: USB 3.2, Form Factor: 2.5-inch',
    storage: 'Capacity: 1 TB, Interface: NVMe PCIe 4.0, Form Factor: M.2 2280',
    ram: 'Capacity: 16 GB, Memory Type: DDR4, Speed: 3200 MT/s, Form Factor: UDIMM',
  };
  manualSpecs.placeholder = examples[category] || "Battery: 56Wh, Weight: 1.6kg";
}

function resetProductForm() {
  originalListing = null;
  document.getElementById("draft-review").hidden = true;
  const form = document.getElementById("product-form");
  if (!form) return;
  form.reset();
  form.elements.icecatId.defaultValue = "";
  form.elements.icecatId.value = "";
  const idInput = form.querySelector('input[name="id"]');
  if (idInput) {
    idInput.value = "";
  }
  editingProductId = null;
  const submitButton = form.querySelector("button[type='submit']");
  if (submitButton) {
    submitButton.textContent = "Publish listing";
  }
  document.getElementById("product-editor-title").textContent = "New listing";
  showStatus("product-status", "");
  renderImagePreview([]);
  const categorySelect = form.querySelector('select[name="category"]');
  if (categorySelect) {
    categorySelect.disabled = false;
    toggleCategoryFields(categorySelect.value);
  } else {
    toggleCategoryFields("");
  }
}

function startEditingProduct(productId) {
  const product = state.products.find((item) => item.id === productId);
  if (!product) return;
  const form = document.getElementById("product-form");
  if (!form) return;
  editingProductId = productId;
  const idInput = form.querySelector('input[name="id"]');
  if (idInput) idInput.value = product.id;
  const categorySelect = form.querySelector('select[name="category"]');
  if (categorySelect) {
    categorySelect.value = product.type || "";
    categorySelect.disabled = true;
  }
  const companySelect = form.querySelector('select[name="companyId"]');
  if (companySelect) companySelect.value = product.companyId || "";
  form.querySelector('input[name="title"]').value = product.title || "";
  const shortNameInput = form.querySelector('input[name="shortName"]');
  if (shortNameInput) shortNameInput.value = product.shortName || "";
  const priceInput = form.querySelector('input[name="price"]');
  if (priceInput) priceInput.value = product.price ?? 0;
  form.querySelector('input[name="gpu"]').value = product.gpu || "";
  form.querySelector('input[name="cpu"]').value = product.cpu || "";
  form.querySelector('input[name="ram"]').value = product.ram || "";
  form.querySelector('input[name="storage"]').value = product.storage || "";
  form.querySelector('input[name="display"]').value = product.display || "";
  const warrantyInput = form.querySelector('input[name="warranty"]');
  if (warrantyInput) warrantyInput.value = product.warranty ?? "";
  form.querySelector('textarea[name="description"]').value = product.description || "";
  const icecatInput = form.querySelector('input[name="icecatId"]');
  if (icecatInput) {
    const icecatId = product.icecatId || product.specsRaw?.icecat?.id || "";
    icecatInput.value = icecatId ? String(icecatId) : "";
    icecatInput.defaultValue = icecatInput.value;
  }
  const manualSpecsTextarea = form.querySelector('textarea[name="manualSpecs"]');
  if (manualSpecsTextarea) {
    manualSpecsTextarea.value = formatManualSpecs(product.specsRaw);
  }
  form.elements.availability.value = product.available === false ? "Out of stock" : "In stock";
  const imagesTextarea = form.querySelector('textarea[name="images"]');
  imagesTextarea.value = (product.images || []).join("\n");
  renderImagePreview(product.images || []);
  const submitButton = form.querySelector("button[type='submit']");
  if (submitButton) submitButton.textContent = "Save changes";
  document.getElementById("product-editor-title").textContent = "Edit listing";
  toggleCategoryFields(product.type || "");
  originalListing = Object.fromEntries(new FormData(form));
  productEditor().showModal();
}

function setEditorBusy(busy) {
  const editor = productEditor();
  if (busy) editor.setAttribute("aria-busy", "true");
  else editor.removeAttribute("aria-busy");
  editor.querySelectorAll("fieldset, [data-close-editor], button[type='submit']").forEach((control) => {
    control.disabled = busy;
  });
}

function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function loadImageForCompression(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Couldn't read this image."));
    };
    image.src = url;
  });
}

function canvasToWebp(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't compress this image."))),
      "image/webp",
      quality
    );
  });
}

async function compressImageForUpload(file) {
  const image = await loadImageForCompression(file);
  const sourceWidth = image.naturalWidth || image.width;
  const sourceHeight = image.naturalHeight || image.height;
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(sourceWidth, sourceHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sourceWidth * scale));
  canvas.height = Math.max(1, Math.round(sourceHeight * scale));
  const context = canvas.getContext("2d", { alpha: true });
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  let blob = await canvasToWebp(canvas, 0.84);
  for (const quality of [0.78, 0.72, 0.66]) {
    if (blob.size <= TARGET_IMAGE_SIZE) break;
    blob = await canvasToWebp(canvas, quality);
  }

  const stem = file.name.replace(/\.[^.]+$/, "") || "product-image";
  return new File([blob], `${stem}.webp`, { type: "image/webp" });
}

function populateCompanySelect(elementId) {
  const select = document.getElementById(elementId);
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">Select Brand</option>';
  state.companies
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((company) => {
      const option = document.createElement("option");
      option.value = company.id;
      option.textContent = company.name;
      select.appendChild(option);
    });
  if (current && state.companies.find((company) => company.id === current)) {
    select.value = current;
  }
}

function updateStats() {
  document.getElementById("stat-admin-brands").textContent = state.companies.length;
  document.getElementById("stat-admin-products").textContent = state.products.length;
  const pending = state.orders.filter(
    (order) => order.status !== "completed" && order.status !== "cancelled"
  ).length;
  document.getElementById("stat-admin-orders").textContent = pending;
}

function showAdminView(view) {
  const panels = Array.from(document.querySelectorAll("[data-admin-view-panel]"));
  const buttons = Array.from(document.querySelectorAll("[data-admin-view]"));
  if (!Object.hasOwn(adminViews, view)) return;
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.adminViewPanel !== view;
  });
  buttons.forEach((button) => {
    const active = button.dataset.adminView === view;
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  document.getElementById("admin-title").textContent = adminViews[view];
  if(view==="analytics") window.loadStoreReport();
  document.getElementById("new-product").hidden = view !== "catalog";
}

function setupAdminViews() {
  document.querySelectorAll("[data-admin-view]").forEach((button) => {
    button.addEventListener("click", () => showAdminView(button.dataset.adminView));
  });
}

function formatDate(value) {
  try {
    return new Intl.DateTimeFormat("en-EG", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

function renderOrders(orders) {
  const workspace = document.getElementById("orders-body");
  if (!workspace) return;
  workspace.innerHTML = "";
  if (!orders.length) {
    const empty = document.createElement("div");
    empty.className = "admin-order-empty";
    empty.textContent = "No orders to display right now.";
    workspace.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  orders.forEach((order) => {
    const items = Array.isArray(order.items) ? order.items : [];
    let orderTotal = 0;
    const itemLines = items
      .map((item) => {
        const product = item.product;
        const quantity = item.quantity || 1;
        const unitPrice = item.unitPrice ?? product?.price;
        const lineTotal = unitPrice == null ? null : Number(unitPrice) * quantity;
        if (Number.isFinite(lineTotal)) orderTotal += lineTotal;
        const title = item.productTitle || product?.title || "Removed listing";
        return `<div class="admin-order-item"><span>${escapeHtml(title)}${product ? "" : '<small>Listing removed</small>'}</span><small>${escapeHtml(quantity)} × ${escapeHtml(formatCurrency(unitPrice))}</small><strong>${escapeHtml(formatCurrency(lineTotal))}</strong></div>`;
      })
      .join("");
    if (Number.isFinite(order.deliveryFee)) orderTotal += order.deliveryFee;
    const payment = { cod: "Cash on delivery", instapay: "InstaPay" }[order.paymentMethod];
    const statusLabel = getStatusLabel(order.status);
    const card = document.createElement("article");
    card.className = "admin-order-card";
    card.innerHTML = `
      <header class="admin-order-header">
        <div>
          <span class="admin-order-kicker">Order reference</span>
          <h3>${escapeHtml(order.id)}</h3>
          <p>Placed ${escapeHtml(formatDate(order.createdAt))}</p>
        </div>
        <div class="status-control" data-status-cell="${escapeHtml(order.id)}"></div>
      </header>
      <div class="admin-order-details">
        <div><span>Customer</span><strong>${escapeHtml(order.customerName || "—")}</strong><small>${order.userId ? "Account customer" : "Guest checkout"}</small></div>
        <div><span>Phone / WhatsApp</span><strong>${escapeHtml(order.phone || "—")}</strong><small>Email: ${escapeHtml(order.email || "—")}</small></div>
        <div class="admin-order-address"><span>Delivery address</span><strong>${escapeHtml(order.address || "—")}</strong></div>
        ${payment ? `<div><span>Payment</span><strong>${payment}</strong></div>` : ""}
        ${Number.isFinite(order.deliveryFee) ? `<div><span>Delivery fee</span><strong>${escapeHtml(formatCurrency(order.deliveryFee))}</strong></div>` : ""}
        ${order.notes ? `<div class="admin-order-notes"><span>Customer notes</span><strong>${escapeHtml(order.notes)}</strong></div>` : ""}
      </div>
      <section class="admin-order-items">
        <div class="admin-order-items-heading"><strong>Order items</strong><strong>${escapeHtml(formatCurrency(orderTotal, items[0]?.product?.currency || "EGP"))}</strong></div>
        ${itemLines || '<div class="admin-order-item"><span>No items recorded</span></div>'}
      </section>
    `;
    const statusCell = card.querySelector("[data-status-cell]");
    if (statusCell) {
      statusCell.innerHTML = `
        <span class="status-pill ${escapeHtml(order.status)}">${escapeHtml(statusLabel)}</span>
        <select class="status-select" aria-label="Update order status" data-order-status="${escapeHtml(order.id)}">
          ${ORDER_STATUS_OPTIONS.map(
            (option) =>
              `<option value="${option.value}"${option.value === order.status ? " selected" : ""}>${option.label}</option>`
          ).join("")}
        </select>
      `;
    }
    fragment.appendChild(card);
  });
  workspace.appendChild(fragment);
}

function renderCompanyList() {
  const list = document.getElementById("company-list");
  if (!list) return;
  list.innerHTML = "";
  if (!state.companies.length) {
    const empty = document.createElement("li");
    empty.textContent = "No brands yet.";
    empty.style.opacity = "0.7";
    list.appendChild(empty);
    return;
  }
  state.companies
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((company) => {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = company.name;
      item.appendChild(name);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "admin-button admin-danger";
      button.dataset.deleteCompany = company.id;
      button.textContent = "Remove";
      item.appendChild(button);
      list.appendChild(item);
    });
}

function renderCatalog() {
  const tbody = document.getElementById("catalog-body");
  const catalogSearch = document.getElementById("catalog-search").value.trim().toLowerCase();
  const category = document.getElementById("catalog-category-filter").value;
  const categoryOptions = document.getElementById("product-category").options;
  const labels = new Map(Array.from(categoryOptions, (option) => [option.value, option.textContent]));
  const filtered = state.products.filter((product) => {
    const text = [product.title, product.shortName, product.company?.name, product.id].join(" ").toLowerCase();
    return (!category || product.type === category) && text.includes(catalogSearch);
  });
  document.getElementById("catalog-count").textContent = `${filtered.length} of ${state.products.length}`;
  tbody.innerHTML = "";
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="admin-empty">${state.products.length
      ? "No listings match these filters."
      : "No listings published yet."}</td></tr>`;
    return;
  }
  const fragment = document.createDocumentFragment();
  filtered
    .sort((a, b) => a.title.localeCompare(b.title))
    .forEach((product) => {
      const company = product.company?.name || state.companies.find((item) => item.id === product.companyId)?.name;
      const photos = new Set(product.images || []).size;
      const typeLabel = labels.get(product.type) || product.type || "—";
      const price = Number(product.price) > 0 ? formatCurrency(product.price, product.currency) : "Contact for price";
      const views = Number.isSafeInteger(product.actualViews) ? product.actualViews.toLocaleString("en-EG") : "—";
      const productId = escapeHtml(product.id);
      const row = document.createElement("tr");
      row.innerHTML = `
      <td><div class="admin-listing">
        ${photos ? '<img alt="" width="52" height="42" loading="lazy" decoding="async" />' : '<span class="admin-thumbnail-placeholder"></span>'}
        <div><strong>${escapeHtml(product.title)}</strong><span class="admin-muted">${escapeHtml(company || "No brand")} · ${photos} ${photos === 1 ? "photo" : "photos"}</span></div>
      </div></td>
      <td class="admin-category">${escapeHtml(typeLabel)}</td>
      <td class="admin-price">${escapeHtml(price)}</td>
      <td class="admin-recorded-views"><span class="admin-view-label">Actual views · </span>${views}</td>
      <td><div class="admin-actions">
        <details><summary>Listing ID</summary><code style="overflow-wrap:anywhere;user-select:all">${productId}</code></details>
        <button type="button" class="admin-button admin-edit" data-edit-product="${productId}">Edit</button>
        <button type="button" class="admin-button admin-danger" data-delete-product="${productId}">Remove</button>
      </div>
      </td>
    `;
      if (photos) {
        const photo = row.querySelector("img");
        photo.addEventListener("error", () => { photo.src = product.images[0]; }, { once: true });
        photo.src = window.NourCard.thumbnail(product.images[0]);
      }
      fragment.appendChild(row);
    });
  tbody.appendChild(fragment);
}

function renderUsersList(search = state.userSearch || "") {
  const tbody = document.getElementById("users-body");
  if (!tbody) return;
  const normalized = search.trim().toLowerCase();
  state.userSearch = search;
  const filtered = state.users.filter((user) => {
    if (!normalized) return true;
    const haystack = `${user.username} ${user.fullName || ""}`.toLowerCase();
    return haystack.includes(normalized);
  });
  tbody.innerHTML = "";
  if (!filtered.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.style.textAlign = "center";
    cell.style.color = "var(--text-muted)";
    cell.textContent = search ? "No users match your search." : "No users found.";
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }
  const fragment = document.createDocumentFragment();
  filtered
    .slice()
    .sort((a, b) => a.username.localeCompare(b.username))
    .forEach((user) => {
      const orderCount = state.orders.filter((order) => order.userId === user.id).length;
      const currentUsername = window.appUser ? window.appUser.username : "";
      const isCurrent = window.appUser && user.username === currentUsername;
      const isAdmin = user.role === "admin";
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><strong>${escapeHtml(user.username)}</strong></td>
        <td>${escapeHtml(user.fullName || "—")}</td>
        <td>${escapeHtml(user.role)}</td>
        <td>${orderCount}</td>
        <td></td>
      `;
      const actionsCell = row.lastElementChild;
      if (actionsCell) {
        if (isAdmin) {
          actionsCell.innerHTML = '<span class="field-hint">Admin accounts are protected</span>';
        } else {
          const button = document.createElement("button");
          button.className = "admin-button admin-danger";
          button.type = "button";
          button.dataset.deleteUser = user.id;
          button.textContent = isCurrent ? "Deactivate (logout first)" : "Remove";
          button.disabled = isCurrent;
          const reset = document.createElement("button");
          reset.className = "admin-button";
          reset.type = "button";
          reset.textContent = "Copy reset link";
          reset.title = "Send this to the customer on the phone number in their account";
          reset.addEventListener("click", () => copyResetLink(user));
          actionsCell.append(reset, " ", button);
        }
      }
      fragment.appendChild(row);
    });
  tbody.appendChild(fragment);
}

async function copyResetLink(user) {
  try {
    const { url } = await fetchJSON(`${API_BASE}/users/${encodeURIComponent(user.id)}/reset-link`, { method: "POST" });
    try {
      await navigator.clipboard.writeText(url);
      showStatus("users-status", `Reset link copied for ${user.username}. It works once and expires in one hour.`);
    } catch {
      window.prompt("Copy this reset link. It works once and expires in one hour.", url);
    }
  } catch (error) {
    showStatus("users-status", error.message || "Could not create a reset link.", "error");
  }
}

async function deleteCompany(companyId) {
  if (!companyId) return;
  const company = state.companies.find((item) => item.id === companyId);
  const confirmed = window.confirm(
    `Delete brand "${company ? company.name : companyId}"? Listings under it will be removed.`
  );
  if (!confirmed) return;
  try {
    await fetchJSON(`${API_BASE}/companies/${encodeURIComponent(companyId)}`, {
      method: "DELETE",
    });
    state.companies = state.companies.filter((item) => item.id !== companyId);
    const removedProductIds = new Set(
      state.products.filter((item) => item.companyId === companyId).map((item) => item.id)
    );
    state.products = state.products.filter((item) => item.companyId !== companyId);
    state.orders = state.orders.map((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const updatedItems = items.map((item) =>
        removedProductIds.has(item.productId) ? { ...item, product: null } : item
      );
      return { ...order, items: updatedItems };
    });
    populateCompanySelect("product-brand");
    renderCompanyList();
    renderCatalog();
    const filteredOrders = state.orderFilter
      ? state.orders.filter((order) => order.status === state.orderFilter)
      : state.orders;
    renderOrders(filteredOrders);
    renderUsersList(state.userSearch);
    updateStats();
    showStatus("company-status", "Brand removed successfully.");
  } catch (error) {
    console.error(error);
    showStatus("company-status", "Could not delete brand. Please try again.", "error");
  }
}

async function deleteProduct(button) {
  const productId = button.dataset.deleteProduct;
  if (!productId) return;
  const product = state.products.find((item) => item.id === productId);
  const confirmed = window.confirm(`Remove "${product ? product.title : productId}" from the storefront? Existing orders will be kept.`);
  if (!confirmed) return;
  button.disabled = true;
  try {
    await fetchJSON(`${API_BASE}/products/${encodeURIComponent(productId)}`, {
      method: "DELETE",
    });
    state.products = state.products.filter((item) => item.id !== productId);
    renderCatalog();
    document.getElementById("catalog-search").focus();
    state.orders = state.orders.map((order) => {
      const items = Array.isArray(order.items) ? order.items : [];
      const updatedItems = items.map((item) =>
        item.productId === productId ? { ...item, product: null } : item
      );
      return { ...order, items: updatedItems };
    });
    const filteredOrders = state.orderFilter
      ? state.orders.filter((order) => order.status === state.orderFilter)
      : state.orders;
    renderOrders(filteredOrders);
    renderUsersList(state.userSearch);
    updateStats();
    showStatus("admin-status", `Removed ${product?.title || "listing"}.`);
  } catch (error) {
    console.error(error);
    const message = {
      401: "Your session expired. Sign in again before removing a listing.",
      403: "Admin access is required to remove listings.",
      404: "This listing has already been removed. Refresh to update inventory.",
      409: error.message,
    }[error.status] || "Couldn't remove the listing. Please try again.";
    showStatus("admin-status", message, "error");
  } finally {
    button.disabled = false;
  }
}

async function updateOrderStatus(orderId, status) {
  if (!orderId || !status) return;
  try {
    const updated = await fetchJSON(`${API_BASE}/orders/${encodeURIComponent(orderId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const index = state.orders.findIndex((order) => order.id === orderId);
    if (index !== -1) {
      state.orders[index] = updated;
    } else {
      state.orders.push(updated);
    }
    const currentFilter = state.orderFilter;
    const filtered = currentFilter
      ? state.orders.filter((order) => order.status === currentFilter)
      : state.orders;
    renderOrders(filtered);
    renderUsersList(state.userSearch);
    updateStats();
    showStatus("orders-status", `Order ${orderId} updated to ${getStatusLabel(status)}.`);
  } catch (error) {
    console.error(error);
    if (error.status === 401) {
      showStatus("orders-status", "Please sign in to manage orders.", "error");
    } else if (error.status === 403) {
      showStatus("orders-status", "Admin privileges are required to update orders.", "error");
    } else {
      showStatus("orders-status", "Could not update order status.", "error");
    }
  }
}

async function deleteUser(userId) {
  if (!userId) return;
  const user = state.users.find((item) => item.id === userId);
  const label = user ? `${user.username}${user.fullName ? ` (${user.fullName})` : ""}` : userId;
  const confirmed = window.confirm(`Remove user "${label}" and their orders?`);
  if (!confirmed) return;
  try {
    await fetchJSON(`${API_BASE}/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
    });
    state.users = state.users.filter((item) => item.id !== userId);
    state.orders = state.orders.filter((order) => order.userId !== userId);
    const filteredOrders = state.orderFilter
      ? state.orders.filter((order) => order.status === state.orderFilter)
      : state.orders;
    renderOrders(filteredOrders);
    renderUsersList(state.userSearch);
    updateStats();
    showStatus("users-status", "User removed.");
    refreshUsers({ quiet: true });
  } catch (error) {
    console.error(error);
    if (error.status === 400) {
      showStatus("users-status", error.message || "Cannot remove that user.", "error");
    } else if (error.status === 401) {
      showStatus("users-status", "Please sign in as an admin first.", "error");
    } else if (error.status === 403) {
      showStatus("users-status", "Admin privileges required to manage users.", "error");
    } else {
      showStatus("users-status", "Could not remove user.", "error");
    }
  }
}

async function loadOrders(status = state.orderFilter || "") {
  try {
    const statusEl = document.getElementById("orders-status");
    if (statusEl) {
      statusEl.textContent = "Refreshing orders…";
    }
    const orders = await fetchJSON(`${API_BASE}/orders`);
    state.orders = orders;
    state.orderFilter = status;
    const filter = document.getElementById("order-status-filter");
    if (filter && filter.value !== state.orderFilter) {
      filter.value = state.orderFilter;
    }
    if (statusEl) statusEl.textContent = "";
    const filtered = status ? orders.filter((order) => order.status === status) : orders;
    renderOrders(filtered);
    renderUsersList(state.userSearch);
    updateStats();
  } catch (error) {
    console.error(error);
    if (error.status === 401) {
      showStatus("orders-status", "Please sign in to view orders.", "error");
    } else if (error.status === 403) {
      showStatus("orders-status", "You need admin privileges to view all orders.", "error");
    } else {
      showStatus("orders-status", "Couldn't load orders—please try again.", "error");
    }
  }
}

async function refreshUsers({ quiet = false } = {}) {
  try {
    const users = await fetchJSON(`${API_BASE}/users`);
    state.users = users.map((user) => ({
      id: user.id,
      username: user.username,
      fullName: user.fullName || "",
      role: user.role,
    }));
    renderUsersList(state.userSearch);
    if (!quiet) {
      showStatus("users-status", "");
    }
  } catch (error) {
    console.error(error);
    if (!quiet) {
      if (error.status === 401) {
        showStatus("users-status", "Please sign in as an admin to manage users.", "error");
      } else if (error.status === 403) {
        showStatus("users-status", "You don't have permission to manage users.", "error");
      } else {
        showStatus("users-status", "Failed to refresh users.", "error");
      }
    }
  }
}

async function bootstrap() {
  try {
    const [companies, products, orders, users] = await Promise.all([
      fetchJSON(`${API_BASE}/companies`),
      fetchJSON(`${API_BASE}/products?view=admin`),
      fetchJSON(`${API_BASE}/orders`),
      fetchJSON(`${API_BASE}/users`),
    ]);
    state.companies = companies;
    state.products = products;
    state.orders = orders;
    state.users = users.map((user) => ({
      id: user.id,
      username: user.username,
      fullName: user.fullName || "",
      role: user.role,
    }));
    state.userSearch = "";
    state.orderFilter = "";
    populateCompanySelect("product-brand");
    renderCompanyList();
    renderCatalog();
    renderOrders(orders);
    renderUsersList();
    document.getElementById("new-product").disabled = false;
    window.enableCatalogAssistant?.();
    document.querySelector("#company-form button[type='submit']").disabled = false;
    showStatus("admin-status", "");
    updateStats();
  } catch (error) {
    console.error(error);
    if (error.status === 401) {
      showStatus("admin-status", "Please sign in as an admin to access the dashboard.", "error");
    } else if (error.status === 403) {
      showStatus("admin-status", "You don't have permission to view this dashboard.", "error");
    } else {
      showStatus("admin-status", "Couldn't load the dashboard. Refresh to try again.", "error");
    }
  }
}

async function handleCompanySubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  try {
    showStatus("company-status", "Creating brand…");
    const company = await fetchJSON(`${API_BASE}/companies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    state.companies.push(company);
    populateCompanySelect("product-brand");
    renderCompanyList();
    updateStats();
    showStatus("company-status", `Brand ${company.name} added.`);
    form.reset();
  } catch (error) {
    console.error(error);
    if (error.status === 401 || error.status === 403) {
      showStatus("company-status", "Admin access required to add brands.", "error");
    } else {
      showStatus("company-status", "Couldn't create brand.", "error");
    }
  }
}

async function handleImageUpload(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file (PNG, JPG, or WebP).");
  }
  if (file.size > MAX_SOURCE_UPLOAD_SIZE) {
    throw new Error("Image exceeds the 25 MB source limit.");
  }
  const compressedFile = await compressImageForUpload(file);
  if (compressedFile.size > MAX_UPLOAD_SIZE) {
    throw new Error("The compressed image is still too large. Try a smaller source image.");
  }
  const result = await fetchJSON(`${API_BASE}/uploads`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filename: compressedFile.name, data: await readFileAsDataURL(compressedFile) }),
  });
  appendImageUrl(result.url);
}

async function attachImages(files) {
  if (!files.length) return;
  setEditorBusy(true);
  const failures = [];
  let attached = 0;
  try {
    for (const [index, file] of files.entries()) {
      showStatus("product-status", `Uploading photo ${index + 1} of ${files.length}…`, "progress");
      try {
        await handleImageUpload(file);
        attached += 1;
      } catch (error) {
        failures.push(`${file.name}: ${error.message}`);
      }
    }
    const summary = `${attached} of ${files.length} photos attached.`;
    showStatus("product-status", [summary, ...failures].join(" "), failures.length ? "error" : "success");
  } finally {
    setEditorBusy(false);
  }
}

async function handleProductSubmit(event) {
  event.preventDefault();
  if (productEditor().hasAttribute("aria-busy")) return;
  const form = event.currentTarget;
  const formData = new FormData(form);
  const payload = Object.fromEntries(formData.entries());
  const editId = payload.id ? payload.id.trim() : "";
  delete payload.id;
  payload.shortName = payload.shortName ? payload.shortName.trim() : "";
  payload.category = form.elements.category.value;
  payload.price = Number(payload.price);
  if (!Number.isFinite(payload.price) || payload.price < 0) {
    showStatus("product-status", "Enter a valid non-negative price in EGP.", "error");
    return;
  }
  if (payload.warranty !== undefined && payload.warranty !== "") {
    payload.warranty = Number(payload.warranty);
  } else {
    payload.warranty = 0;
  }
  payload.icecatId = payload.icecatId ? payload.icecatId.trim() : "";
  payload.manualSpecs = payload.manualSpecs ? payload.manualSpecs.trim() : "";
  if (!payload.icecatId || (editId && payload.icecatId === form.elements.icecatId.defaultValue)) {
    delete payload.icecatId;
  }
  if (!payload.manualSpecs && !editId) {
    delete payload.manualSpecs;
  }
  const changed = key => !editId || !originalListing || formData.get(key) !== originalListing[key];
  const manualSpecsError = changed("manualSpecs") && validateManualSpecsFormat(payload.manualSpecs || "");
  if (manualSpecsError) {
    showStatus("product-status", manualSpecsError, "error");
    return;
  }
  payload.images = parseImageList(payload.images);
  if (payload.category !== "laptop") {
    delete payload.gpu;
    delete payload.cpu;
    delete payload.ram;
    delete payload.storage;
    delete payload.display;
  }
  if (editId && originalListing) {
    for (const key of Object.keys(payload)) {
      if (key === "category" || !changed(key)) delete payload[key];
    }
    // Specs and stock are saved together, so editing one never resets the other.
    if (payload.manualSpecs !== undefined) payload.availability = form.elements.availability.value;
    if (!Object.keys(payload).length) {
      showStatus("product-status","No changes to save.");
      return;
    }
  }
  setEditorBusy(true);
  try {
    showStatus("product-status", editId ? "Updating listing…" : "Publishing listing…", "progress");
    const endpoint = editId ? `${API_BASE}/products/${encodeURIComponent(editId)}` : `${API_BASE}/products`;
    const method = editId ? "PATCH" : "POST";
    const product = await fetchJSON(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const index = state.products.findIndex((item) => item.id === product.id);
    if (index === -1) {
      state.products.push({ actualViews: 0, ...product });
    } else {
      state.products[index] = { ...state.products[index], ...product };
    }
    if(!document.getElementById("draft-review").hidden) document.getElementById("listing-json").value="";
    productEditor().close();
    renderCatalog();
    updateStats();
    const savedButton = editId && Array.from(document.querySelectorAll("[data-edit-product]"))
      .find((button) => button.dataset.editProduct === product.id);
    (savedButton || document.getElementById("new-product")).focus();
    showStatus(
      "admin-status",
      editId ? `Listing ${product.title} updated.` : `Listing ${product.title} is live.`
    );
  } catch (error) {
    console.error(error);
    if (error.status === 401 || error.status === 403) {
      showStatus("product-status", "Admin access required to publish listings.", "error");
    } else {
      showStatus(
        "product-status",
        error && error.message ? error.message : "Couldn't publish listing.",
        "error"
      );
    }
  } finally {
    setEditorBusy(false);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupAdminViews();

  const companyForm = document.getElementById("company-form");
  const productForm = document.getElementById("product-form");
  const orderFilter = document.getElementById("order-status-filter");
  const uploadButton = document.getElementById("image-upload-button");
  const imageFileInput = document.getElementById("image-file-input");
  const imagesTextarea = document.querySelector('#product-form textarea[name="images"]');
  const imagePreview = document.getElementById("image-preview");
  const companyList = document.getElementById("company-list");
  const catalogBody = document.getElementById("catalog-body");
  const ordersBody = document.getElementById("orders-body");
  const userSearchInput = document.getElementById("user-search");
  const usersBody = document.getElementById("users-body");
  const categorySelect = document.getElementById("product-category");
  const catalogCategory = document.getElementById("catalog-category-filter");
  const editor = productEditor();

  if (companyForm) companyForm.addEventListener("submit", handleCompanySubmit);
  if (productForm) productForm.addEventListener("submit", handleProductSubmit);
  document.getElementById("new-product").addEventListener("click", () => {
    resetProductForm();
    editor.showModal();
  });
  editor.querySelectorAll("[data-close-editor]").forEach((button) => {
    button.addEventListener("click", () => editor.close());
  });
  editor.addEventListener("cancel", (event) => {
    if (editor.hasAttribute("aria-busy")) event.preventDefault();
  });
  editor.addEventListener("close", resetProductForm);
  document.getElementById("catalog-search").addEventListener("input", renderCatalog);
  Array.from(categorySelect.options).slice(1).forEach((option) => {
    catalogCategory.appendChild(option.cloneNode(true));
  });
  catalogCategory.addEventListener("change", renderCatalog);
  if (categorySelect) {
    categorySelect.addEventListener("change", (event) => toggleCategoryFields(event.target.value));
  }
  if (orderFilter) {
    orderFilter.addEventListener("change", (event) => {
      loadOrders(event.target.value);
    });
  }
  if (uploadButton && imageFileInput) {
    uploadButton.addEventListener("click", () => imageFileInput.click());
    imageFileInput.addEventListener("change", (event) => {
      const files = Array.from(event.target.files || []);
      event.target.value = "";
      attachImages(files);
    });
  }
  if (imagesTextarea) {
    imagesTextarea.addEventListener("input", () => syncImagePreview());
    syncImagePreview();
  }
  if (imagePreview) {
    imagePreview.addEventListener("click", (event) => {
      const target = event.target.closest
        ? event.target.closest("button[data-remove-image]")
        : null;
      if (!target) return;
      const url = target.dataset.removeImage;
      if (!url || !imagesTextarea) return;
      const filtered = parseImageList(imagesTextarea.value).filter((item) => item !== url);
      imagesTextarea.value = filtered.join("\n");
      renderImagePreview(filtered);
    });
  }

  resetProductForm();
  if (companyList) {
    companyList.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-delete-company]");
      if (!button) return;
      deleteCompany(button.dataset.deleteCompany);
    });
  }
  if (catalogBody) {
    catalogBody.addEventListener("click", (event) => {
      const editButton = event.target.closest("button[data-edit-product]");
      if (editButton) {
        startEditingProduct(editButton.dataset.editProduct);
        return;
      }
      const deleteButton = event.target.closest("button[data-delete-product]");
      if (deleteButton) deleteProduct(deleteButton);
    });
  }
  if (ordersBody) {
    ordersBody.addEventListener("change", (event) => {
      const select = event.target.closest("select[data-order-status]");
      if (!select) return;
      const { orderStatus } = select.dataset;
      if (!orderStatus) return;
      select.disabled = true;
      updateOrderStatus(orderStatus, select.value).finally(() => {
        if (document.body.contains(select)) {
          select.disabled = false;
        }
      });
    });
  }
  if (userSearchInput) {
    userSearchInput.addEventListener("input", (event) => {
      renderUsersList(event.target.value);
    });
  }
  if (usersBody) {
    usersBody.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-delete-user]");
      if (!button) return;
      deleteUser(button.dataset.deleteUser);
    });
  }
  if (window.appUser) {
    handleAuthChange(window.appUser);
  }

  document.addEventListener("app:user", (event) => {
    handleAuthChange(event.detail);
  });
});
