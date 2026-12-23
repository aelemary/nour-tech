document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("site-nav");
  if (!toggle || !nav) return;
  const accountMenu = nav.querySelector(".nav-account-menu");
  const lang=document.documentElement.dataset.locale || (document.documentElement.dir==='rtl'?'ar':'en');
  const catalog=window.NourCatalog;
  if(catalog && document.documentElement.dataset.locale){
    document.querySelectorAll('a[href^="/category.html"],a[href="/"],a[href="/#buying-guide"]').forEach(link=>{
      const url=new URL(link.href);
      link.href=url.pathname==='/'?(lang==='ar'?'/ar':'/')+url.hash:catalog.url(url.searchParams.get('type'),lang);
    });
    const active=document.documentElement.dataset.category;
    const target=location.pathname==='/'||location.pathname==='/ar'?location.pathname:catalog.url(active,lang);
    nav.querySelector('a[href="'+target+'"]')?.setAttribute('aria-current','page');
  }
  const categoryPage = window.location.pathname === "/category.html";
  const breadcrumb = document.querySelector('.detail-layout .breadcrumbs a[href^="/category.html"]');
  const category = new URLSearchParams(categoryPage ? window.location.search : breadcrumb?.search)
    .get("type")?.toLowerCase();
  if (categoryPage || breadcrumb) {
    const exactLink = Array.from(nav.querySelectorAll("a")).find((link) =>
      link.getAttribute("href") === `/category.html?type=${category}`
    );
    const catalogLink = exactLink || nav.querySelector('a[href="/category.html"]');
    catalogLink?.setAttribute("aria-current", categoryPage && (exactLink || !category) ? "page" : "location");
  }

  const setOpen = (open) => {
    document.body.classList.toggle("nav-open", open);
    if (toggle.getAttribute("aria-expanded") !== String(open)) {
      toggle.setAttribute("aria-expanded", String(open));
      toggle.textContent = open ? "Close" : "Menu";
    }
    if (!open && accountMenu) accountMenu.open = false;
  };

  toggle.addEventListener("click", () => {
    const open = !document.body.classList.contains("nav-open");
    setOpen(open);
  });

  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      setOpen(false);
    }
  });

  document.addEventListener("click", (event) => {
    if (!nav.contains(event.target) && !toggle.contains(event.target)) {
      setOpen(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    const focusInMenu = nav.contains(document.activeElement) || document.activeElement === toggle;
    if (event.key !== "Escape" || !focusInMenu) return;
    if (accountMenu?.open) {
      accountMenu.open = false;
      accountMenu.querySelector("summary").focus();
    } else if (document.body.classList.contains("nav-open")) {
      setOpen(false);
      toggle.focus();
    }
  });

  window.addEventListener("resize", () => {
    if (!window.matchMedia("(max-width: 860px)").matches) {
      setOpen(false);
    }
  });

  setupSearch(catalog, lang);
});

const refreshCart = () => {
  const badge = document.getElementById("cart-count");
  if (!badge || !window.Cart) return;
  const count = window.Cart.count();
  badge.textContent = count;
  badge.classList.toggle("is-empty", !count);
};
window.NourNav = { updateCart: refreshCart };
document.addEventListener("DOMContentLoaded", refreshCart);
addEventListener("pageshow", refreshCart);
addEventListener("storage", refreshCart);

// Header search with live product suggestions from the whole catalog, on every page.
function setupSearch(catalog, lang) {
  const form = document.getElementById("header-search");
  const input = form?.querySelector("input");
  if (!input) return;
  const arabic = () => document.documentElement.dir === "rtl";
  const resultsUrl = () => {
    const url = new URL(catalog ? catalog.url("", lang) : `/${arabic() ? "ar" : "en"}/catalog`, location.origin);
    const search = input.value.trim();
    if (search) url.searchParams.set("search", search);
    return url.pathname + url.search;
  };
  form.addEventListener("submit", (event) => { event.preventDefault(); location.href = resultsUrl(); });

  const list = document.createElement("div");
  list.id = "search-suggestions";
  list.className = "search-suggestions";
  list.setAttribute("role", "listbox");
  list.dataset.i18nIgnore = "";
  list.hidden = true;
  form.append(list);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-autocomplete", "list");
  let timer, request, active = -1;
  const close = () => { list.hidden = true; active = -1; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const option = (href, className) => {
    const link = document.createElement("a");
    link.href = href; link.className = className; link.tabIndex = -1;
    link.setAttribute("role", "option"); link.id = `suggestion-${list.children.length}`;
    list.append(link);
    return link;
  };
  async function load() {
    const query = input.value.trim();
    request?.abort();
    if (query.length < 2) return close();
    request = new AbortController();
    try {
      const response = await fetch(`/api/suggest?q=${encodeURIComponent(query)}&lang=${arabic() ? "ar" : "en"}`, { signal: request.signal });
      if (!response.ok) return close();
      const { total, items } = await response.json();
      list.replaceChildren();
      active = -1;
      input.removeAttribute("aria-activedescendant");
      if (!items.length) { close(); return; }
      for (const item of items) {
        const link = option(item.url, "suggestion");
        const image = document.createElement("img");
        image.src = item.image || "/data/nourtechsmall.png"; image.alt = ""; image.width = 48; image.height = 40;
        const text = document.createElement("span"), title = document.createElement("strong"), specs = document.createElement("small"), price = document.createElement("b");
        title.textContent = item.title; specs.textContent = item.specs; title.dir = specs.dir = "auto";
        const amount = Number(item.price).toLocaleString("en-US");
        price.textContent = item.price > 0 ? (arabic() ? `${amount} جنيه` : `EGP ${amount}`) : "";
        text.append(title, specs); link.append(image, text, price);
      }
      option(resultsUrl(), "suggestion-all").textContent = arabic() ? `شوف كل النتايج (${total})` : `See all ${total} results`;
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
    } catch { /* A newer keystroke replaced this request, or the network dropped. */ }
  }
  input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(load, 180); });
  input.addEventListener("keydown", (event) => {
    const options = Array.from(list.children);
    if (event.key === "Escape" && !list.hidden) { event.preventDefault(); return close(); }
    if (list.hidden || !options.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      active = (active + (event.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + options.length) % options.length;
      options.forEach((node, index) => node.setAttribute("aria-selected", String(index === active)));
      input.setAttribute("aria-activedescendant", options[active].id);
    } else if (event.key === "Enter" && active >= 0) { event.preventDefault(); options[active].click(); }
  });
  form.addEventListener("focusout", (event) => { if (!form.contains(event.relatedTarget)) close(); });
}
