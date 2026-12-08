(function () {
  const labels = Object.freeze({
    laptop: "Laptops",
    gpu: "Graphics Cards",
    hdd: "Hard Drives",
    storage: "SSDs & Storage",
    ram: "RAM",
    cpu: "Processors",
    motherboard: "Motherboards",
    power: "Power Supplies",
    desktop: "Desktop PCs",
    monitor: "Monitors",
    printer: "Printers",
    accessory: "Accessories",
  });

  function type(value) {
    const key = String(value || "").trim().toLowerCase();
    return Object.hasOwn(labels, key) ? key : "";
  }

  function url(value) {
    const key = type(value);
    return key ? `/category.html?type=${key}` : "/category.html";
  }

  function heading(value) {
    return labels[type(value)] || "All products";
  }

  function page(value) {
    const label = heading(value);
    if (value === "laptop") return {
      heading: "Laptop Store Egypt",
      title: "Nour Tech Laptop Store Egypt | Shop Laptops",
      description: "Shop laptops in Egypt from Nour Tech for gaming, work, and study. Compare brands, EGP prices, and detailed specifications.",
    };
    if (value === "gpu") return {
      heading: "Buy Graphics Cards in Egypt",
      title: "Nour Tech Egypt | Buy GPUs & Graphics Cards",
      description: "Buy graphics cards in Egypt from Nour Tech. Compare GPU brands, EGP prices, and detailed specifications.",
    };
    return {
      heading: label,
      title: value ? `${label} in Egypt | Nour Tech` : "Laptops, Graphics Cards & PC Parts | Nour Tech Egypt",
      description: value
        ? `Shop ${label.toLowerCase()} at Nour Tech Egypt. Compare brands, specifications, and prices in EGP.`
        : "Browse laptops, graphics cards, storage, RAM, and PC parts at Nour Tech Egypt. Compare brands and prices in EGP.",
    };
  }

  const categories = { labels, type, url, heading, page };
  if (typeof module === "object" && module.exports) module.exports = categories;
  else window.NourCatalog = categories;
})();
