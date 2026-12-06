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

  if (!laptop) {
    const memory = capacity(gpu, /\b(\d+)\s*(GB)\b/i) || capacity(title, /\b(\d+)\s*(GB)\b/i);
    const modelOnly = gpuModel && !cardTitle.toLowerCase().includes(gpuModel.toLowerCase()) ? gpuModel : "";
    return { cardTitle, cardSpecs: [modelOnly, memory].filter(Boolean).join(" · ") };
  }

  const cpu = compactText(product.cpu).replace(/[™®]/g, "");
  const storage = compactText(product.storage);
  const driveSize = capacity(storage, /\b(\d+(?:[.,]\d+)?)\s*(GB|TB)\b/i);
  const driveType = /\b(?:SSD|NVMe)\b/i.test(storage) ? "SSD" : /\bHDD\b/i.test(storage) ? "HDD" : "";
  const bits = [
    cpu.match(CPU_MODEL)?.[0] || searchableTitle.match(CPU_MODEL)?.[0] || clipWords(cpu, 22),
    gpuModel,
    capacity(compactText(product.ram), /\b(\d+)\s*(GB)\b/i)
      || capacity(title, /\b(\d+)\s*(GB)\s*(?:LPDDR|DDR|RAM)/i),
    driveSize ? [driveSize, driveType].filter(Boolean).join(" ") : "",
  ];
  return { cardTitle, cardSpecs: bits.filter(Boolean).join(" · ") };
}

module.exports = { catalogCardText };
