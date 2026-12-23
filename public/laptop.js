// Behaviour for the server-rendered product page.
document.addEventListener("DOMContentLoaded", () => {
  const data = document.getElementById("catalog-data");
  const layout = document.getElementById("detail-layout");
  if (!data || !layout) return;
  const product = JSON.parse(data.textContent);
  const arabic = document.documentElement.dir === "rtl";
  window.ntStats?.view(product.id);

  // Photos: swipe on phones, thumbnails and arrow keys everywhere.
  const track = layout.querySelector("[data-gallery]");
  const thumbs = Array.from(layout.querySelectorAll("[data-slide]"));
  const slides = track ? Array.from(track.children) : [];
  let active = 0;
  const goTo = (index) => {
    const slide = slides[Math.min(Math.max(index, 0), slides.length - 1)];
    if (slide) track.scrollBy({ left: slide.getBoundingClientRect().left - track.getBoundingClientRect().left, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  thumbs.forEach((thumb) => thumb.addEventListener("click", () => goTo(Number(thumb.dataset.slide))));
  track?.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    goTo(active + ((event.key === "ArrowRight") !== arabic ? 1 : -1));
  });
  if (track && slides.length > 1) {
    const watcher = new IntersectionObserver((entries) => entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      active = slides.indexOf(entry.target);
      thumbs.forEach((thumb, index) => index === active ? thumb.setAttribute("aria-current", "true") : thumb.removeAttribute("aria-current"));
    }), { root: track, threshold: 0.6 });
    slides.forEach((slide) => watcher.observe(slide));
  }

  // Buying
  const add = layout.querySelector("[data-add-cart]");
  const buy = layout.querySelector("[data-buy-now]");
  const status = document.getElementById("order-status");
  const addToCart = () => {
    window.Cart.add(product.id);
    window.NourNav?.updateCart();
    const link = document.createElement("a");
    link.href = "/cart.html";
    link.textContent = "View Cart";
    const text = document.createElement("span");
    text.textContent = "Added to your cart.";
    status.replaceChildren(text, " ", link);
    status.className = "order-status toast";
  };
  add?.addEventListener("click", addToCart);
  buy?.addEventListener("click", () => {
    window.Cart.setBuyNow(product.id, 1);
    location.href = `/checkout.html?source=buy&item=${encodeURIComponent(product.id)}`;
  });
  const bar = layout.querySelector("[data-buy-bar]");
  if (bar && buy) {
    const barButton = bar.querySelector("[data-bar-add]");
    barButton.addEventListener("click", () => {
      addToCart();
      const label = barButton.textContent;
      barButton.disabled = true;
      barButton.textContent = arabic ? "اتضاف ✓" : "Added ✓";
      setTimeout(() => { barButton.disabled = false; barButton.textContent = label; }, 1200);
    });
    new IntersectionObserver(([entry]) => {
      const past = !entry.isIntersecting;
      bar.hidden = !past;
      document.body.classList.toggle("has-buy-bar", past);
    }).observe(buy.closest(".btn-stack"));
  }

  // View counter
  const metric = document.getElementById("product-view-count");
  async function countView() {
    if (document.visibilityState !== "visible") {
      document.addEventListener("visibilitychange", countView, { once: true });
      return;
    }
    try {
      const response = await fetch(`/api/product-views/${encodeURIComponent(product.id)}`, { method: "POST", credentials: "same-origin" });
      if (!response.ok) return;
      const { value } = await response.json();
      if (!Number.isSafeInteger(value) || value < 0) return;
      metric.textContent = `${arabic ? "المشاهدات" : "Views"} · ${value.toLocaleString(arabic ? "ar-EG" : "en-EG")}`;
      metric.hidden = false;
    } catch { /* View tracking is optional for the product page. */ }
  }
  addEventListener("pageshow", (event) => { if (event.persisted) countView(); });
  countView();
  window.ntReviews?.(product);
});
