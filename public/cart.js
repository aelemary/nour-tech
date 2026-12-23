document.addEventListener("DOMContentLoaded", () => {
  const { esc, hasPrice, thumbnail } = window.NourCard;
  const body = document.getElementById("cart-body");
  const status = document.getElementById("cart-status");
  const money = (value) => (hasPrice(value) ? `EGP ${Number(value).toLocaleString("en-US")}` : "Price on request");
  const tr = (en, ar) => (document.documentElement.dir === "rtl" ? ar : en);
  let products = null;

  function say(message, error = false) {
    status.className = message ? `order-status toast${error ? " error" : ""}` : "order-status";
    status.textContent = message;
  }

  function render() {
    const cart = window.Cart.read();
    const lines = cart.map((entry) => ({ ...entry, product: products?.find((item) => item.id === entry.id) })).filter((line) => line.product);
    document.getElementById("cart-empty").hidden = lines.length > 0;
    document.getElementById("cart-content").hidden = !lines.length;
    window.NourNav?.updateCart();
    body.innerHTML = lines.map(({ product, quantity }) => {
      const name = product.cardTitle || product.shortName || product.title;
      const image = product.images?.[0] || "/data/nourtechsmall.png";
      const out = product.available === false;
      return `<li class="cart-line" data-id="${esc(product.id)}">
        <img src="${esc(thumbnail(image))}" data-original="${esc(image)}" alt="" width="96" height="80" />
        <div class="cart-line-text"><a href="/laptop.html?id=${encodeURIComponent(product.id)}" dir="auto">${esc(name)}</a>
          ${product.cardSpecs ? `<span class="field-hint" dir="auto">${esc(product.cardSpecs)}</span>` : ""}
          ${out ? '<span class="stock-out">Out of stock</span>' : ""}</div>
        <strong class="cart-line-total">${money(Number(product.price) * quantity)}</strong>
        <div class="stepper" role="group" data-i18n-ignore aria-label="${tr("Quantity", "الكمية")}">
          <button type="button" data-step="-1" aria-label="${tr("One less", "قلل واحد")}"${quantity <= 1 ? " disabled" : ""}>−</button>
          <output>${quantity}</output>
          <button type="button" data-step="1" aria-label="${tr("One more", "زوّد واحد")}"${quantity >= 99 ? " disabled" : ""}>+</button>
        </div>
        <button type="button" class="link-button" data-remove>Remove</button>
      </li>`;
    }).join("");
    body.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => { img.src = img.dataset.original; }, { once: true }));
    const total = lines.reduce((sum, { product, quantity }) => sum + (Number(product.price) || 0) * quantity, 0);
    document.getElementById("cart-total").textContent = money(total);
    const blocked = lines.some(({ product }) => product.available === false);
    const checkout = document.getElementById("checkout-button");
    checkout.toggleAttribute("inert", blocked);
    checkout.classList.toggle("is-disabled", blocked);
    if (blocked) say("Remove the out-of-stock item to continue.", true);
  }

  body.addEventListener("click", (event) => {
    const line = event.target.closest(".cart-line");
    const step = event.target.closest("[data-step]");
    if (!line) return;
    const id = line.dataset.id;
    if (step) {
      const current = window.Cart.read().find((entry) => entry.id === id)?.quantity || 1;
      window.Cart.updateQuantity(id, Math.max(1, current + Number(step.dataset.step)));
      say("");
      render();
      const again = Array.from(body.children).find((node) => node.dataset.id === id)?.querySelector(`[data-step="${step.dataset.step}"]`);
      again?.focus();
    } else if (event.target.closest("[data-remove]")) {
      window.Cart.remove(id);
      say("Removed from cart.");
      render();
    }
  });
  document.getElementById("clear-cart").addEventListener("click", () => {
    window.Cart.clear();
    say("Cart cleared.");
    render();
  });

  (async () => {
    const ids = window.Cart.read().map((entry) => entry.id);
    if (!ids.length) return render();
    try {
      const response = await fetch(`/api/products?view=card&ids=${encodeURIComponent(ids.join(","))}`);
      if (!response.ok) throw new Error(response.status);
      products = await response.json();
      const gone = ids.filter((id) => !products.some((product) => product.id === id));
      gone.forEach((id) => window.Cart.remove(id));
      if (gone.length) say("Some cart items are no longer available.", true);
      render();
    } catch {
      document.getElementById("cart-empty").hidden = true;
      say("Couldn't load the cart right now—refresh and try again.", true);
    }
  })();
});
