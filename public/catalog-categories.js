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

  // "Core i7-13650HX" and "Core i7-14700HX" are one choice to a shopper: Core i7.
  function cpuFamily(value) {
    const text = String(value || "").replace(/[™®]/g, "");
    const core = text.match(/\bCore\s+(Ultra\s+)?(i?)([3579])\b/i);
    if (core) return `Core ${core[1] ? "Ultra " : ""}${core[2] ? "i" : ""}${core[3]}`;
    const ryzen = text.match(/\bRyzen\s+(AI\s+)?([3579])\b/i);
    if (ryzen) return `Ryzen ${ryzen[1] ? "AI " : ""}${ryzen[2]}`;
    const short = text.match(/\b([ir])([3579])[ -]?\d{3,5}/i);
    return short ? (short[1].toLowerCase() === "i" ? `Core i${short[2]}` : `Ryzen ${short[2]}`) : "";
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
fields.cpu = cpuFamily(product.cpu) || cpuFamily(product.title);
      fields.graphics = gpuModel || (/\b(?:integrated|UHD|Iris|Intel Graphics)\b/i.test(gpu) ? "Integrated" : "");
      fields.memory = cap(product.ram || m.Memory);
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
      grouped.get(key).push(key === "cpu" ? cpuFamily(value) || value : value);
    }
    const fields = product.facets || specFacets(product);
    return Array.from(grouped).every(([key, values]) => values.includes(fields[key]));
  }

  const searchAliases = {
    laptop: "notebook notebooks laptops laptop لابتوب لاب توب لابات",
    gpu: "gpu gpus graphics card graphics cards video card vga كارت شاشة كروت الشاشة كرت شاشة",
    cpu: "cpu cpus processor processors معالج معالجات بروسيسور",
    motherboard: "motherboard motherboards mainboard mainboards لوحة ام لوحات ام ماذربورد",
    ram: "ram memory memories رامات رام ذاكرة",
    storage: "ssd ssds solid state drive solid state drives storage تخزين اس اس دي",
    hdd: "hdd hdds hard drive hard drives hard disk hard disks هارد هاردات قرص صلب",
    power: "psu psus power supply power supplies باور سبلاي مزود طاقة",
    desktop: "desktop desktops pc computers كمبيوتر مكتبي كيسة",
    monitor: "monitor monitors screen screens display displays شاشة شاشات",
    printer: "printer printers طابعة طابعات",
    accessory: "accessory accessories peripherals اكسسوارات ملحقات",
  };

  function searchWords(value) {
    return String(value ?? "").replace(/[™®©]/g, "").normalize("NFKD").toLowerCase()
      .replace(/\p{M}|[™®©ـ]/gu, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) % 16))
      .replace(/×/g, "x")
      .replace(/(?<=\p{L})(?=\d)|(?<=\d)(?=\p{L})/gu, " ")
      .match(/[\p{L}\p{N}]+/gu) || [];
  }

  function productSearchText(product) {
    return [...new Set(searchWords([
      product.title, product.shortName, product.cardTitle, product.description,
      product.company?.name, product.type, labels[product.type],
      searchAliases[product.type], product.cardSpecs, product.gpu, product.cpu,
      product.ram, product.storage, product.display,
      product.specsRaw ? JSON.stringify(product.specsRaw) : "",
      product.searchText,
    ].filter(Boolean).join(" ")))].join(" ");
  }

  // Accept a single misspelling or adjacent transposition in longer words.
  // Hardware model numbers must still match exactly.
  function similarWord(query, word) {
    if (query.length < 5 || !/^\p{L}+$/u.test(query) || !/^\p{L}+$/u.test(word)) return false;
    if (Math.abs(query.length - word.length) > 1) return false;
    let index = 0;
    while (index < query.length && query[index] === word[index]) index++;
    const left = query.slice(index), right = word.slice(index);
    if (query.length === word.length) {
      return left.slice(1) === right.slice(1) ||
        (left[0] === right[1] && left[1] === right[0] && left.slice(2) === right.slice(2));
    }
    return query.length > word.length ? left.slice(1) === right : left === right.slice(1);
  }

  function matchesSearch(product, query) {
    const terms = searchWords(query);
    if (!terms.length) return true;
    const words = productSearchText(product).split(" ");
    const indexed = new Set(words);
    return terms.every(term => indexed.has(term) || (
      /^\p{L}+$/u.test(term) && words.some(word =>
        word === term + "s" || term === word + "s" ||
        (term.length >= 3 && word.startsWith(term)) || similarWord(term, word)
      )
    ));
  }

  // Categories with the most products come first.
  function typesBySize(products) {
    const counts = new Map();
    products.forEach((product) => counts.set(product.type, (counts.get(product.type) || 0) + 1));
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a) || Object.keys(labels).indexOf(a) - Object.keys(labels).indexOf(b));
  }

  const sorts = ["popular", "price-asc", "price-desc"];

  // In-stock items lead, unpriced items trail. `rank` comes from real orders, then real visits.
  function sortProducts(products, order = "popular") {
    const price = (product) => {
      const value = Number(product.price);
      return Number.isFinite(value) && value > 0 ? value : null;
    };
    return products.slice().sort((a, b) => {
      const stock = Number(a.available === false) - Number(b.available === false);
      if (stock) return stock;
      const x = price(a), y = price(b);
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      if (order === "price-desc") return y - x;
      if (order !== "price-asc" && Number.isInteger(a.rank) && Number.isInteger(b.rank)) return a.rank - b.rank;
      return x - y;
    });
  }

  // Self-hosted manufacturer marks. Aliases retain their original catalog names.
  const brandLogos = new Map([
    ["acer", "acer.svg"], ["adata", "adata.webp"], ["addlink", "addlink.webp"],
    ["amd", "amd.svg"], ["amd radeon", "amd.svg"], ["apacer", "apacer.webp"],
    ["asus", "asus.svg"], ["crucial", "crucial.webp"], ["dell", "dell.svg"],
    ["hiksemi", "hiksemi.webp"], ["hp", "hp.svg"], ["intel", "intel.svg"],
    ["kingston", "kingstontechnology.svg"], ["kingston technology", "kingstontechnology.svg"],
    ["lenovo", "lenovo.svg"], ["lexar", "lexar.webp"], ["msi", "msi.svg"],
    ["nvidia", "nvidia.svg"], ["nvidia geforce", "nvidia.svg"], ["ramos", "ramos.webp"],
    ["razer", "razer.svg"], ["samsung", "samsung.svg"], ["sandisk", "sandisk.webp"],
    ["timetec", "timetec.webp"], ["transcend", "transcend.webp"], ["twinmos", "twinmos.webp"],
    ["western digital", "westerndigital.webp"], ["wd", "westerndigital.webp"],
  ]);
  const brandLogo = (name) => brandLogos.get(String(name || "").trim().toLowerCase()) || "";

  const categories = { typesBySize, matchesSearch, productSearchText, sorts, sortProducts, brandLogo, cpuFamily, paths, slug, locale, productPath, labels, type, category, matchesCategory, url, heading, page, facetLabels, specFacets, matchesSpecFacets };
  if (typeof module === "object" && module.exports) module.exports = categories;
  else window.NourCatalog = categories;
})();
