const GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID = 5838618467;
let currentItems = [];
let mode = "cart";

const shop = window.NourShop;
const byId = (id) => document.getElementById(id);
const isArabic = () => document.documentElement.dir === "rtl";
const formatCurrency = (amount) => `EGP ${Number(amount || 0).toLocaleString("en-US")}`;

function showStatus(message, error = true) {
  const box = byId("checkout-status");
  box.className = message ? `order-status toast${error ? " error" : ""}` : "order-status";
  box.textContent = message || "";
  if (message) box.scrollIntoView({ block: "center", behavior: "smooth" });
}

// Subtotal, delivery and total always come from the same place.
function totals() {
  const subtotal = currentItems.reduce((sum, item) => sum + (Number(item.price) || 0) * item.quantity, 0);
  const delivery = shop.deliveryFee(byId("governorate").value);
  return { subtotal, delivery, total: subtotal + (delivery || 0) };
}

function renderTotals() {
  const { subtotal, delivery, total } = totals();
  byId("checkout-subtotal").textContent = formatCurrency(subtotal);
  byId("checkout-delivery").textContent = delivery === null ? "Choose your governorate" : formatCurrency(delivery);
  byId("checkout-total").textContent = formatCurrency(total);
  byId("checkout-submit-total").textContent = delivery === null ? "" : formatCurrency(total);
}

function renderSummary() {
  const empty = !currentItems.length;
  byId("checkout-empty").hidden = !empty;
  byId("checkout-content").hidden = empty;
  byId("summary-list").replaceChildren(...currentItems.map((item) => {
    const line = document.createElement("li");
    const name = document.createElement("span"), price = document.createElement("span");
    name.dir = "auto";
    name.textContent = item.shortName || item.title;
    price.textContent = item.quantity > 1 ? `${item.quantity} × ${formatCurrency(item.price)}` : formatCurrency(item.price);
    line.append(name, price);
    return line;
  }));
  renderTotals();
}

function renderGovernorates() {
  const select = byId("governorate"), chosen = select.value;
  while (select.options.length > 1) select.remove(1);
  shop.governorates.forEach(([en, ar]) => select.add(new Option(isArabic() ? ar : en, en)));
  Array.from(select.options).slice(1).forEach((option) => { option.dataset.i18nIgnore = ""; });
  select.value = chosen;
}

function orderReference(id) {
  return id ? `NT-${String(id).slice(-8).toUpperCase()}` : "Nour Tech order";
}

function estimatedDeliveryDate(createdAt) {
  const date = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(date.getTime())) return "";

  // Nour Tech delivers Sunday–Thursday. Give Google the latest promised date: two business days.
  let businessDays = 0;
  while (businessDays < 2) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day >= 0 && day <= 4) businessDays += 1;
  }
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function showGoogleCustomerReviewOptIn(order) {
  if (!order?.id || !order?.email) return;

  const surveyConfig = {
    merchant_id: GOOGLE_CUSTOMER_REVIEWS_MERCHANT_ID,
    order_id: order.id,
    email: order.email,
    delivery_country: "EG",
    estimated_delivery_date: estimatedDeliveryDate(order.createdAt),
  };

  const renderSurvey = () => {
    if (!window.gapi?.load) return;
    window.gapi.load("surveyoptin", () => {
      if (window.gapi?.surveyoptin?.render) {
        window.gapi.surveyoptin.render(surveyConfig);
      }
    });
  };

  window.renderOptIn = renderSurvey;
  const existingScript = document.getElementById("google-customer-reviews-opt-in");
  if (existingScript) {
    renderSurvey();
    return;
  }

  const script = document.createElement("script");
  script.id = "google-customer-reviews-opt-in";
  script.src = "https://apis.google.com/js/platform.js?onload=renderOptIn";
  script.async = true;
  script.defer = true;
  script.addEventListener("error", () => {
    // An ad blocker must not interfere with displaying the completed order.
  });
  document.head.appendChild(script);
}

function trackPurchase(order, total, items = [], shipping = 0) {
  const transactionId = String(order?.id || "").trim();
  if (!transactionId) return;

  const storageKey = `nour-tech-purchase:${transactionId}`;
  try {
    if (sessionStorage.getItem(storageKey)) return;
    sessionStorage.setItem(storageKey, "1");
  } catch (error) {
    // Tracking must still work when browser storage is unavailable.
  }

  const value = Number(total) || 0;
  const purchaseItems = items.map((item) => ({
    id: String(item.id || ""),
    name: item.shortName || item.title || "Nour Tech product",
    brand: item.company?.name || "Nour Tech",
    category: item.type || "hardware",
    price: Number(item.price) || 0,
    quantity: Number(item.quantity) || 1,
  }));

  if (typeof window.gtag === "function") {
    window.gtag("event", "purchase", {
      transaction_id: transactionId,
      affiliation: "Nour Tech Egypt",
      value,
      shipping,
      currency: "EGP",
      items: purchaseItems.map((item) => ({
        item_id: item.id,
        item_name: item.name,
        item_brand: item.brand,
        item_category: item.category,
        price: item.price,
        quantity: item.quantity,
      })),
    });
  }

  if (typeof window.fbq === "function") {
    window.fbq(
      "track",
      "Purchase",
      {
        value,
        currency: "EGP",
        content_type: "product",
        content_ids: purchaseItems.map((item) => item.id).filter(Boolean),
        contents: purchaseItems.map((item) => ({
          id: item.id,
          quantity: item.quantity,
          item_price: item.price,
        })),
        num_items: purchaseItems.reduce((sum, item) => sum + item.quantity, 0),
      },
      { eventID: transactionId }
    );
  }
}

function showSuccess(order, summary, items) {
  byId("checkout-content").hidden = true;
  byId("checkout-intro").hidden = true;
  const reference = orderReference(order.id);
  byId("success-order-id").textContent = reference;
  byId("success-phone").textContent = order.phone;
  byId("success-payment").textContent = shop.payment(order.paymentMethod)?.en || "";
  byId("success-total").textContent = formatCurrency(summary.total);
  byId("success-email-note").textContent = order.confirmationEmailSent ? "A confirmation with your order details has been sent to your email." : "";
  const chat = byId("success-whatsapp");
  chat.dataset.whatsappText = isArabic() ? `السلام عليكم، بخصوص الطلب ${reference}` : `Hello, about my order ${reference}`;
  window.NourContact?.apply(byId("checkout-success"));
  byId("checkout-success").hidden = false;
  trackPurchase(order, summary.total, items, summary.delivery);
  showGoogleCustomerReviewOptIn(order);
  window.scrollTo({ top: 0, behavior: "instant" });
}

async function loadItems() {
  const params = new URLSearchParams(window.location.search);
  mode = params.get("source") === "buy" ? "buy" : "cart";
  const wanted = mode === "buy"
    ? [window.Cart.getBuyNow() || (params.get("item") ? { id: params.get("item"), quantity: 1 } : null)].filter(Boolean)
    : window.Cart.read();
  if (!wanted.length) return renderSummary();
  try {
    const response = await fetch(`/api/products?ids=${encodeURIComponent(wanted.map((item) => item.id).join(","))}`);
    if (!response.ok) throw new Error(response.status);
    const products = await response.json();
    currentItems = wanted.map((entry) => {
      const product = products.find((item) => item.id === entry.id);
      return product && { ...product, quantity: entry.quantity || 1 };
    }).filter((item) => item && item.available !== false && Number(item.price) > 0);
    if (currentItems.length) window.ntStats?.begin(currentItems);
    renderSummary();
    if (currentItems.length < wanted.length) showStatus("Some checkout items are no longer available.");
  } catch {
    showStatus("Couldn't load checkout items—refresh and try again.");
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = byId("checkout-submit");
  const data = Object.fromEntries(new FormData(form));
  const phoneField = form.elements.phone;
  const validPhone = Boolean(shop.egyptianMobile(data.phone));
  byId("phone-error").hidden = validPhone;
  phoneField.setAttribute("aria-invalid", String(!validPhone));
  if (!validPhone) return phoneField.focus();
  button.disabled = true;
  showStatus("");
  try {
    const response = await fetch("/api/orders", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...data,
        items: currentItems.map((item) => ({ productId: item.id, quantity: item.quantity })),
        analytics: window.ntStats?.order(),
      }),
    });
    const order = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(order.error || "");
    window.ntStats?.finish();
    const summary = totals(), items = currentItems;
    if (mode === "cart") window.Cart.clear();
    else { window.Cart.clearBuyNow(); window.Cart.remove(items[0].id); }
    window.NourNav?.updateCart();
    currentItems = [];
    showSuccess(order, summary, items);
  } catch (error) {
    showStatus(error instanceof TypeError || !error.message ? "Couldn't submit the order—please try again." : error.message);
  } finally {
    button.disabled = false;
  }
}

function prefill(user) {
  if (!user) return;
  const { customerName, phone, email } = byId("checkout-form").elements;
  customerName.value ||= user.fullName || "";
  if (user.username?.includes("@")) email.value ||= user.username;
  else phone.value ||= shop.egyptianMobile(user.username);
}

document.addEventListener("DOMContentLoaded", () => {
  renderGovernorates();
  byId("governorate").addEventListener("change", renderTotals);
  byId("checkout-form").elements.phone.addEventListener("input", (event) => {
    event.target.removeAttribute("aria-invalid");
    byId("phone-error").hidden = true;
  });
  byId("checkout-form").addEventListener("submit", handleSubmit);
  prefill(window.appUser);
  loadItems();
});
document.addEventListener("nour:languagechange", renderGovernorates);
document.addEventListener("app:user", (event) => prefill(event.detail));
