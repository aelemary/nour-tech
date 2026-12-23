// Delivery and payment rules shared by the checkout page and the server.
(function () {
  const NEAR_FEE = 100;
  const FAR_FEE = 200;
  const governorates = Object.freeze([
    ["Cairo", "القاهرة"], ["Giza", "الجيزة"], ["Alexandria", "الإسكندرية"], ["Aswan", "أسوان"],
    ["Asyut", "أسيوط"], ["Beheira", "البحيرة"], ["Beni Suef", "بني سويف"], ["Dakahlia", "الدقهلية"],
    ["Damietta", "دمياط"], ["Faiyum", "الفيوم"], ["Gharbia", "الغربية"], ["Ismailia", "الإسماعيلية"],
    ["Kafr El Sheikh", "كفر الشيخ"], ["Luxor", "الأقصر"], ["Matrouh", "مطروح"], ["Minya", "المنيا"],
    ["Monufia", "المنوفية"], ["New Valley", "الوادي الجديد"], ["North Sinai", "شمال سيناء"],
    ["Port Said", "بورسعيد"], ["Qalyubia", "القليوبية"], ["Qena", "قنا"], ["Red Sea", "البحر الأحمر"],
    ["Sharqia", "الشرقية"], ["Sohag", "سوهاج"], ["South Sinai", "جنوب سيناء"], ["Suez", "السويس"],
  ]);
  const payments = Object.freeze([
    { id: "cod", en: "Cash on delivery", ar: "الدفع عند الاستلام" },
    { id: "instapay", en: "InstaPay", ar: "إنستاباي" },
  ]);
  // Temporary themes switch on and off by date (Cairo time, both days included).
  const seasons = Object.freeze([{ name: "winter", from: "2026-12-20", until: "2027-02-28" }]);
  function activeSeason(now = new Date()) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
    return seasons.find((season) => today >= season.from && today <= season.until)?.name || "";
  }
  const near = new Set(["Cairo", "Giza"]);

  // Returns null until a valid governorate is chosen.
  function deliveryFee(name) {
    if (!governorates.some(([en]) => en === name)) return null;
    return near.has(name) ? NEAR_FEE : FAR_FEE;
  }
  const payment = (id) => payments.find((method) => method.id === id) || null;

  // Egyptian mobiles are stored as 01XXXXXXXXX however the customer types them.
  function egyptianMobile(value) {
    const digits = String(value ?? "")
      .replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) % 16))
      .replace(/\D/g, "").replace(/^(?:00)?20(?=1)/, "0");
    return /^01[0125]\d{8}$/.test(digits) ? digits : "";
  }

  const config = { NEAR_FEE, FAR_FEE, governorates, payments, seasons, activeSeason, deliveryFee, payment, egyptianMobile };
  if (typeof module === "object" && module.exports) module.exports = config;
  else window.NourShop = config;
})();
