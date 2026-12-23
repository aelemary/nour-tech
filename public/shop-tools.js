// Compare, add-to-cart from cards, and photo fallbacks. Works on any server- or browser-rendered card.
(() => {
  const isArabic = () => document.documentElement.dir === "rtl";
  const tr = (en, ar) => (isArabic() ? ar : en);
  const el = (tag, text, cls) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; };
  const button = (label, fn, cls) => { const node = el("button", label, cls); node.type = "button"; node.onclick = fn; return node; };
  const KEY = "nt-compare-v1";
  let ids = [];
  try { ids = JSON.parse(localStorage.getItem(KEY) || "[]").filter((id) => typeof id === "string" && /^[a-f0-9-]{36}$/i.test(id)).slice(0, 3); } catch { /* Storage can be disabled. */ }
  const tray = el("div", null, "nt-tray"), modal = el("dialog", null, "nt-dialog");
  for (const node of [tray, modal]) node.dataset.i18nIgnore = "";
  document.body.append(tray, modal);

  function refresh() {
    tray.hidden = !ids.length;
    tray.replaceChildren(button(`${tr("Compare", "قارن")} (${ids.length}/3)`, show, "btn btn-primary"), button(tr("Clear", "امسح الكل"), () => { ids = []; save(); }, "btn btn-outline"));
    document.querySelectorAll("[data-compare]").forEach((node) => {
      const active = ids.includes(node.dataset.compare);
      const label = active ? tr("Remove from compare", "شيل من المقارنة") : tr("Compare", "قارن");
      node.setAttribute("aria-pressed", String(active));
      if (node.hasAttribute("data-compare-text")) node.textContent = label;
      else { node.setAttribute("aria-label", label); node.title = label; }
    });
    document.body.classList.toggle("nt-comparing", ids.length > 0);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* Keep the in-memory list. */ } refresh(); }

  let version = 0;
  async function show() {
    const current = ++version;
    const head = el("div", null, "nt-line"), box = el("div", tr("Loading…", "بنحمّل…"), "nt-scroll");
    head.append(el("h2", tr("Compare products", "قارن المنتجات")), button(tr("Close", "اقفل"), () => modal.close(), "btn btn-outline"));
    modal.replaceChildren(head, box);
    if (!modal.open) modal.showModal();
    try {
      const response = await fetch("/api/products?ids=" + encodeURIComponent(ids.join(",")));
      if (!response.ok) throw Error();
      const list = await response.json();
      if (current !== version) return;
      const table = el("table"), row = el("tr");
      row.append(el("th", tr("Product", "المنتج")));
      const data = ids.map((id) => {
        const p = list.find((item) => item.id === id), cell = el("th");
        if (p) {
          const link = el("a", p.title || p.shortName);
          link.href = window.NourCatalog.productPath(p);
          if (p.images?.[0]) { const img = el("img"); img.alt = ""; img.src = p.images[0]; link.prepend(img); }
          cell.append(link);
        } else cell.append(tr("Unavailable", "مش متاح"));
        cell.append(button(tr("Remove", "شيل"), () => { ids = ids.filter((item) => item !== id); save(); if (ids.length) show(); else modal.close(); }, "link-button"));
        row.append(cell);
        if (!p) return {};
        const { Availability, ...manual } = p.specsRaw?.manual || {};
        return {
          [tr("Price", "السعر")]: p.price > 0 ? Number(p.price).toLocaleString("en-EG") + " EGP" : tr("Contact us", "كلّمنا"),
          [tr("Warranty (years)", "الضمان بالسنين")]: p.warranty || "—",
          [tr("Brand", "الماركة")]: p.company?.name, Processor: p.cpu, Graphics: p.gpu, Memory: p.ram, Storage: p.storage, Display: p.display,
          ...Object.fromEntries(Object.entries(manual).filter(([, value]) => ["number", "string"].includes(typeof value))),
        };
      });
      table.append(row);
      for (const field of new Set(data.flatMap(Object.keys))) {
        const values = data.map((item) => item[field] || "—");
        if (values.every((value) => value === "—")) continue;
        const line = el("tr");
        if (new Set(values).size > 1) line.className = "nt-diff";
        line.append(el("th", field), ...values.map((value) => el("td", value)));
        table.append(line);
      }
      box.replaceChildren(table);
      if (ids.length < 2) head.after(el("p", tr("Choose another product to compare.", "اختار منتج تاني عشان تقارن.")));
    } catch { box.textContent = tr("Could not load products. Try again.", "المنتجات محمّلتش. جرّب تاني."); }
  }

  document.addEventListener("click", (event) => {
    const compare = event.target.closest("[data-compare]");
    if (compare) {
      const id = compare.dataset.compare;
      if (ids.includes(id)) ids = ids.filter((item) => item !== id);
      else if (ids.length === 3) { show(); return; }
      else ids.push(id);
      save();
      return;
    }
    const add = event.target.closest("[data-card-add]");
    if (!add || !window.Cart || add.disabled) return;
    window.Cart.add(add.dataset.cardAdd);
    window.NourNav?.updateCart();
    const label = add.textContent;
    add.disabled = true;
    add.textContent = tr("Added ✓", "اتضاف ✓");
    setTimeout(() => { add.disabled = false; add.textContent = label; }, 1200);
  });

  // Small photos may not exist yet for a new listing: fall back to the original, then the logo.
  function repair(img) {
    if (img.dataset.full) { img.src = img.dataset.full; delete img.dataset.full; }
    else if (img.closest(".product-media, .gallery-track") && !img.src.endsWith("/data/nourtechsmall.png")) img.src = "/data/nourtechsmall.png";
  }
  document.addEventListener("error", (event) => { if (event.target.tagName === "IMG") repair(event.target); }, true);
  document.querySelectorAll("img[data-full]").forEach((img) => { if (img.complete && !img.naturalWidth && img.currentSrc) repair(img); });

  window.NourCompare = { refresh };
  document.addEventListener("nour:languagechange", refresh);
  refresh();
})();
