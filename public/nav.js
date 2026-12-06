document.addEventListener("DOMContentLoaded", () => {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("site-nav");
  if (!toggle || !nav) return;
  const accountMenu = nav.querySelector(".nav-account-menu");
  const categoryPage = window.location.pathname === "/category.html";
  const breadcrumb = document.querySelector('.detail-layout .breadcrumbs a[href^="/category.html"]');
  const category = new URLSearchParams(categoryPage ? window.location.search : breadcrumb?.search)
    .get("type")?.toLowerCase();
  if (category === "laptop" || category === "gpu") {
    const categoryLink = nav.querySelector(`a[href="/category.html?type=${category}"]`);
    categoryLink?.setAttribute("aria-current", categoryPage ? "page" : "location");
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
    if (!window.matchMedia("(max-width: 760px)").matches) {
      setOpen(false);
    }
  });

  const searchForm = document.getElementById("header-search");
  if (searchForm && searchForm.dataset.searchBound !== "true") {
    searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const search = String(new FormData(searchForm).get("search") || "").trim();
      const url = new URL("/category.html", window.location.origin);
      if (search) url.searchParams.set("search", search);
      window.location.href = url.toString();
    });
  }
});
