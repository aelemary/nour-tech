const FOOTER_API_BASE = "/api";
const GOOGLE_CUSTOMER_REVIEWS_BADGE_MERCHANT_ID = 5838618467;
const META_PIXEL_ID = "2442652012911953";

function initMetaPixel() {
  const localHosts = new Set(["localhost", "127.0.0.1"]);
  if (localHosts.has(window.location.hostname)) return;
  if (["/admin.html", "/reset-password.html"].includes(window.location.pathname)) return;
  if (window.fbq) return;

  const fbq = function () {
    fbq.callMethod ? fbq.callMethod.apply(fbq, arguments) : fbq.queue.push(arguments);
  };
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  const firstScript = document.getElementsByTagName("script")[0];
  if (firstScript?.parentNode) {
    firstScript.parentNode.insertBefore(script, firstScript);
  } else {
    document.head.appendChild(script);
  }

  window.fbq("init", META_PIXEL_ID);
  window.fbq("track", "PageView");
}

async function fetchFooterJSON(url, options = {}) {
  const response = await fetch(url, { credentials: "include", ...options });
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }
  return response.json();
}

function normalizePhoneForWhatsApp(value = "") {
  const digits = String(value || "").replace(/[^\d]/g, "");
  return digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
}

function setFooterYear() {
  const yearEl = document.getElementById("year");
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }
}

function loadVercelAnalytics() {
  const localHosts = new Set(["localhost", "127.0.0.1"]);
  if (localHosts.has(window.location.hostname)) return;
  if (document.querySelector('script[data-vercel-analytics]')) return;

  const script = document.createElement("script");
  script.defer = true;
  script.src = "/_vercel/insights/script.js";
  script.dataset.vercelAnalytics = "true";
  document.head.appendChild(script);
}

function loadGoogleCustomerReviewsBadge() {
  const localHosts = new Set(["localhost", "127.0.0.1"]);
  if (localHosts.has(window.location.hostname)) return;
  if (document.getElementById("merchantWidgetScript")) return;

  const startBadge = () => {
    if (!window.merchantwidget?.start) return;
    window.merchantwidget.start({
      merchant_id: GOOGLE_CUSTOMER_REVIEWS_BADGE_MERCHANT_ID,
      position: "BOTTOM_RIGHT",
      region: "EG",
    });
  };

  const script = document.createElement("script");
  script.id = "merchantWidgetScript";
  script.src = "https://www.gstatic.com/shopping/merchant/merchantwidget.js";
  script.defer = true;
  script.addEventListener("load", startBadge, { once: true });
  document.head.appendChild(script);
}

// Contact details from the database, applied to every phone, email, WhatsApp and map link.
let contactDetails = {
  salesHotline: "01034898787", whatsapp: "01034898787",
  supportEmail: "nourelemary28@gmail.com", address: "القاهرة - مدينة نصر",
};

function applyContact(root = document) {
  const { salesHotline, whatsapp, supportEmail, address } = contactDetails;
  const arabic = document.documentElement.dir === "rtl";
  root.querySelectorAll("[data-contact-link]").forEach((link) => {
    const email = link.dataset.contactLink === "supportEmail";
    link.href = email ? `mailto:${supportEmail}` : `tel:+${normalizePhoneForWhatsApp(salesHotline)}`;
    if (!link.children.length) link.textContent = email ? supportEmail : salesHotline;
  });
  root.querySelectorAll("[data-whatsapp-link]").forEach((link) => {
    const text = link.dataset.whatsappText;
    link.href = `https://wa.me/${normalizePhoneForWhatsApp(whatsapp)}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
  });
  const english = { "القاهرة": "Cairo", "القاهرة - مدينة نصر": "Nasr City, Cairo" }[address] || address;
  root.querySelectorAll("[data-contact-address]").forEach((node) => { node.textContent = arabic ? address : english; });
  root.querySelectorAll("[data-map-link]").forEach((link) => {
    link.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
  });
}
window.NourContact = { apply: applyContact };
document.addEventListener("nour:languagechange", () => applyContact());

async function initFooter() {
  initMetaPixel();
  setFooterYear();
  loadVercelAnalytics();
  loadGoogleCustomerReviewsBadge();
  applyContact();
  try {
    const contact = await fetchFooterJSON(`${FOOTER_API_BASE}/contact`);
    for (const [key, value] of Object.entries(contact || {})) {
      if (typeof value === "string" && value.trim()) contactDetails[key] = value.trim();
    }
    applyContact();
  } catch (error) { /* The built-in details above stay in place. */ }
}

document.addEventListener("DOMContentLoaded", initFooter);
