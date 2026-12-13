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

  const components = new Set(["gpu", "hdd", "storage", "ram", "cpu", "motherboard", "power"]);

  function category(value) {
    return value === "components" ? value : type(value);
  }

  function matchesCategory(value, group) {
    const key = type(value);
    return group === "components" ? components.has(key) : !group || key === group;
  }

  const paths = { laptop:'laptops', gpu:'graphics-cards', hdd:'hard-drives', storage:'storage', ram:'memory', cpu:'processors', motherboard:'motherboards', power:'power-supplies', desktop:'desktops', monitor:'monitors', printer:'printers', accessory:'accessories', components:'components' };
  function slug(value) {
    return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  }
  function locale() {
    return typeof document !== 'undefined' && document.documentElement.lang.startsWith('ar') ? 'ar' : 'en';
  }
  function productPath(p, lang = locale()) {
    const name = slug(p.shortName || p.title).slice(0,65).replace(/-+$/,'') || 'hardware';
    return '/' + lang + '/product/' + name + '-' + encodeURIComponent(p.id);
  }
  function url(value, lang = locale()) {
    const key = category(value);
    return '/' + lang + '/' + (paths[key] || 'catalog');
  }

  function heading(value) {
    if (value === "components") return "Components";
    return labels[type(value)] || "All products";
  }

  function page(value) {
    const label = heading(value);
    if (value === "laptop") return {
      heading: "Laptops",
      title: "Nour Tech Laptop Store Egypt | Shop Laptops",
      description: "Shop laptops in Egypt from Nour Tech for gaming, work, and study. Compare brands, EGP prices, and detailed specifications.",
    };
    if (value === "gpu") return {
      heading: "Graphics Cards",
      title: "Nour Tech Egypt | Buy GPUs & Graphics Cards",
      description: "Buy graphics cards in Egypt from Nour Tech. Compare GPU brands, EGP prices, and detailed specifications.",
    };
    return {
      heading: label,
      title: value ? `${label} in Egypt | Nour Tech` : "Laptops & Components | Nour Tech Egypt",
      description: value
        ? `Shop ${label.toLowerCase()} at Nour Tech Egypt. Compare brands, specifications, and prices in EGP.`
        : "Browse laptops, graphics cards, storage, RAM, and PC parts at Nour Tech Egypt. Compare brands and prices in EGP.",
    };
  }


  const facetLabels = Object.freeze({
    cpu: "Processor", graphics: "Graphics", memory: "RAM", size: "Screen size",
    resolution: "Resolution", panel: "Panel", refresh: "Refresh rate",
    capacity: "Capacity", connection: "Connection", location: "Drive type", vram: "Video memory",
  });

  // Prefer an explicit total; multiply only a leading module/drive configuration.
  function totalCapacity(value, memoryOnly = false) {
    const input = String(value || "").replace(/[\u200e\u200f]/g, "").trim();
    const pattern = memoryOnly ? /^\s*(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*G(?:B)?\b/i : /^\s*(\d+)\s*[x×]\s*(\d+(?:\.\d+)?)\s*([TG])(?:B)?\b/i;
    const modules = input.match(pattern);
    if (modules) return String(Number(modules[1]) * Number(modules[2])) + (memoryOnly ? "GB" : modules[3].toUpperCase() + "B");
    const size = input.match(memoryOnly ? /\b(\d+(?:\.\d+)?)\s*(G)(?:B)?\b/i : /\b(\d+(?:\.\d+)?)\s*([TG])(?:B)?\b/i);
    return size ? size[1] + size[2].toUpperCase() + "B" : "";
  }

  function specFacets(product) {
    const m = product.specsRaw?.manual || {};
    const raw = product.specsRaw || {};
    const text = (value) => String(value || "");
    const match = (value, regex) => text(value).match(regex)?.[0] || "";
    const cap = (value) => match(value, /\b\d+(?:\.\d+)?\s*(?:TB|GB)\b/i).replace(/\s+/g, "").toUpperCase();
    const gpu = text(product.gpu || m.GPU || product.title).replace(/[™®]/g, "");
    const gpuModel = match(gpu, /\b(?:RTX|GTX|RX|Arc)\s*[A-Z]?\d{3,4}(?:\s*(?:Ti|SUPER|XT|XTX))?\b/i).toUpperCase().replace(/^(RTX|GTX|RX)(?=\d)/, "$1 ").replace(/(?<=\d)(TI|SUPER|XT|XTX)$/, " $1");
    const fields = {};
    if (product.type === "laptop") {
      fields.cpu = match(text(product.cpu || product.title).replace(/[™®]/g, ""), /\b(?:Core\s+(?:Ultra\s+)?i?[3579][ -]*\d{3,5}[A-Z]*|Ryzen\s+(?:AI\s+)?[3579][ -]+\d{3,4}[A-Z]*|[ir][3579][ -]+\d{3,5}[A-Z]*)\b/i);
      fields.graphics = gpuModel || (/\b(?:integrated|UHD|Iris|Intel Graphics)\b/i.test(gpu) ? "Integrated" : "");
      fields.memory = totalCapacity(product.ram || raw.ram || m.Memory, true);
    } else if (product.type === "monitor") {
      fields.size = match(m["Screen Size"] || product.display, /\d+(?:\.\d+)?/) || "";
      if (fields.size) fields.size += '"';
      fields.resolution = match(m.Resolution || product.display, /\d{3,4}\s*[x×]\s*\d{3,4}/i).replace(/\s*[x×]\s*/i, " × ");
      fields.panel = match(m["Panel Type"] || product.display, /\b(?:IPS|VA|TN|OLED)\b/i).toUpperCase();
      fields.refresh = match(m["Refresh Rate"] || product.display, /\b\d+\s*Hz\b/i).replace(/\s+/g, "");
    } else if (product.type === "storage" || product.type === "hdd") {
      fields.capacity = cap(m.Capacity || raw.capacity || product.title);
      const iface = text(m.Interface || raw.interface);
      fields.connection = /USB/i.test(iface) ? "USB" : /NVMe|PCIe/i.test(iface) ? "NVMe" : /SATA/i.test(iface) ? "SATA" : "";
      const form = text(m["Form Factor"] || raw.form_factor);
      fields.location = /portable|external/i.test(form) || /USB/i.test(iface) ? "External" : /SATA|NVMe|PCIe/i.test(iface) ? "Internal" : "";
    } else if (product.type === "gpu") {
      fields.graphics = gpuModel;
      fields.vram = cap(m["Video Memory"] || gpu);
    }
    return Object.fromEntries(Object.entries(fields).filter(([, value]) => value));
  }

  function matchesSpecFacets(product, selections = []) {
    const grouped = new Map();
    for (const selection of selections) {
      const colon = selection.indexOf(":");
      if (colon < 1) continue;
      const key = selection.slice(0, colon);
      if (!Object.hasOwn(facetLabels, key)) continue;
      const value = selection.slice(colon + 1);
      if (!value) continue;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(value);
    }
    const fields = product.facets || specFacets(product);
    return Array.from(grouped).every(([key, values]) => values.includes(fields[key]));
  }

  const categories = { paths, slug, locale, productPath, labels, type, category, matchesCategory, url, heading, page, facetLabels, totalCapacity, specFacets, matchesSpecFacets };
  if (typeof module === "object" && module.exports) module.exports = categories;
  else window.NourCatalog = categories;
})();
