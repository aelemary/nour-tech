const { totalCapacity } = require("../public/catalog-categories");
const LAPTOP_CONFIG = /\s+(?=(?:(?:Intel\s+)?Core\s+(?:Ultra\s+)?(?:i?[3579])\b|(?:AMD\s+)?Ryzen[™®]?\s+(?:AI\s+)?[3579]\b|[ir][3579][ -]?\d{3,}|(?:RTX|GTX)\s*\d{4}|\d+\s*GB\s*(?:RAM|DDR|LPDDR)))/i;
const GPU_MODEL = /\b(?:RTX|GTX|RX|Arc)[™®]?\s*[A-Z]?\d{3,4}(?:\s+(?:Ti|SUPER|XT|XTX)){0,2}\b/i;
const CPU_MODEL = /\b(?:Ryzen(?:\s+AI)?\s+[3579][ -]+\d{3,}[A-Z]*|Core\s+(?:Ultra\s+)?(?:i[3579][ -]?|[3579]\s+)\d{3,}[A-Z]*|[ir][3579][ -]?\d{3,}[A-Z]*)\b/i;

const compactText = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

function clipWords(value, limit) {
  if (value.length <= limit) return value;
  const head = value.slice(0, limit - 1);
  const space = head.lastIndexOf(" ");
  return `${space >= limit / 2 ? head.slice(0, space) : head}…`;
}

function capacity(value, units) {
  return value.match(units)?.slice(1).join(" ").toUpperCase() || "";
}

const COMPONENT_FIELDS = {
  hdd: ["Capacity", "Interface", "Form Factor", "Speed"],
  storage: ["Capacity", "Interface", "Form Factor", "Read Speed", "Write Speed"],
  ram: ["Capacity", "Memory Type", "Speed", "Form Factor"],
  monitor: ["Screen Size", "Resolution", "Panel Type", "Refresh Rate", "Ports", "Brightness", "Response Time", "Contrast Ratio", "Speakers"],
  gpu: ["GPU", "Video Memory", "Memory Type", "Memory Bus", "CUDA Cores", "Interface", "Memory Speed"],
};

function componentSpecs(product) {
  const fields = COMPONENT_FIELDS[product.type];
  if (!Array.isArray(fields)) return [];
  const source = product.specsRaw?.manual || {};
  const values = new Map(Object.entries(source).map(([label, value]) => [label.toLowerCase(), compactText(value)]));
  if (product.type === "hdd" && !values.has("capacity")) {
    values.set("capacity", capacity(compactText(product.title), /\b(\d+(?:[.,]\d+)?)\s*(TB|GB)\b/i));
  }
  return fields.map((label) => [label, values.get(label.toLowerCase())]).filter(([, value]) => value);
}

function catalogCardText(product) {
  const title = compactText(product.title);
  const searchableTitle = title.replace(/[™®]/g, "");
  const shortName = compactText(product.shortName);
  const laptop = product.type === "laptop";
  const configStart = laptop ? title.search(LAPTOP_CONFIG) : -1;
  const model = configStart > 5 ? title.slice(0, configStart).replace(/[\s|,;:–—-]+$/, "") : title;
  const cardTitle = clipWords(shortName && shortName.length <= 62 ? shortName : model, 62);
  const gpu = compactText(product.gpu).replace(/[™®]/g, "");
  const gpuModel = gpu.match(GPU_MODEL)?.[0] || searchableTitle.match(GPU_MODEL)?.[0] || clipWords(gpu, 23);

  if (product.type === "gpu") {
    const memory = capacity(gpu, /\b(\d+)\s*(GB)\b/i) || capacity(title, /\b(\d+)\s*(GB)\b/i);
    const modelOnly = gpuModel && !cardTitle.toLowerCase().includes(gpuModel.toLowerCase()) ? gpuModel : "";
    return { cardTitle, cardSpecs: [modelOnly, memory].filter(Boolean).join(" · ") };
  }

  if (!laptop) {
    return { cardTitle, cardSpecs: componentSpecs(product).slice(0, product.type === "monitor" ? 4 : 3).map(([, value]) => clipWords(value, 24)).join(" · ") };
  }

  const cpu = compactText(product.cpu).replace(/[™®]/g, "");
  const storage = compactText(product.storage);
  const driveSize = totalCapacity(storage);
  const driveType = /\b(?:SSD|NVMe)\b/i.test(storage) ? "SSD" : /\bHDD\b/i.test(storage) ? "HDD" : "";
  const bits = [
    cpu.match(CPU_MODEL)?.[0] || searchableTitle.match(CPU_MODEL)?.[0] || clipWords(cpu, 22),
    gpuModel,
    totalCapacity(product.ram || product.specsRaw?.manual?.Memory, true).replace(/GB$/, " GB")
      || capacity(title, /\b(\d+)\s*(GB)\s*(?:LPDDR|DDR|RAM)/i),
    driveSize ? [driveSize.replace(/([GT]B)$/, " $1"), driveType].filter(Boolean).join(" ") : "",
  ];
  return { cardTitle, cardSpecs: bits.filter(Boolean).join(" · ") };
}

module.exports = { catalogCardText, componentSpecs };
