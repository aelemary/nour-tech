(function () {
  const STORAGE_KEY = "nourtech-cart";
  const BUY_NOW_KEY = "nourtech-buy-now";
  const memory = new Map();

  function safeParse(value, fallback) {
    if (!value) return fallback;
    try {
      const parsed = JSON.parse(value);
      return parsed ?? fallback;
    } catch (error) {
      console.error("Failed to parse cart storage", error);
      return fallback;
    }
  }

  function safeGet(key) {
    if (memory.has(key)) return memory.get(key);
    try {
      return localStorage.getItem(key);
    } catch (error) {
      console.error("Unable to access localStorage", error);
      return null;
    }
  }

  function safeSet(key, value) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, value);
      memory.delete(key);
    } catch (error) {
      console.error("Unable to persist cart data", error);
    }
  }

  function safeRemove(key) {
    memory.set(key, null);
    try {
      localStorage.removeItem(key);
      memory.delete(key);
    } catch (error) {
      console.error("Unable to clear cart data", error);
    }
  }

  function readCart() {
    return normalizeItems(safeParse(safeGet(STORAGE_KEY), []));
  }

  function normalizeItems(items) {
    if (!Array.isArray(items)) return [];
    const unique = new Map();
    for (const item of items) {
      if (!item || typeof item.id !== "string" || !item.id.trim()) continue;
      const quantity = Number(item.quantity);
      if (!Number.isFinite(quantity) || quantity < 1) continue;
      unique.set(item.id, Math.min(99, (unique.get(item.id) || 0) + Math.floor(quantity)));
    }
    return Array.from(unique, ([id, quantity]) => ({ id, quantity }));
  }

  function writeCart(items) {
    safeSet(STORAGE_KEY, JSON.stringify(normalizeItems(items)));
  }

  function add(laptopId, quantity = 1) {
    const cart = readCart();
    const addition = normalizeItems([{ id: laptopId, quantity }])[0];
    if (!addition) return cart;
    quantity = addition.quantity;
    const item = cart.find((entry) => entry.id === laptopId);
    if (item) {
      item.quantity = Math.min((item.quantity || 0) + quantity, 99);
    } else {
      cart.push({ id: laptopId, quantity });
    }
    writeCart(cart);
    window.ntStats?.cart(addition.id);
    return cart;
  }

  function updateQuantity(laptopId, quantity) {
    const cart = readCart();
    const item = cart.find((entry) => entry.id === laptopId);
    if (!item) return cart;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      const filtered = cart.filter((entry) => entry.id !== laptopId);
      writeCart(filtered);
      return filtered;
    }
    item.quantity = Math.max(1, Math.min(Math.round(quantity), 99));
    writeCart(cart);
    return cart;
  }

  function remove(laptopId) {
    const filtered = readCart().filter((item) => item.id !== laptopId);
    writeCart(filtered);
    return filtered;
  }

  function clear() {
    safeRemove(STORAGE_KEY);
  }

  function count() {
    return readCart().reduce((total, item) => total + (item.quantity || 0), 0);
  }

  function setBuyNow(laptopId, quantity = 1) {
    const item = normalizeItems([{ id: laptopId, quantity }])[0];
    if (item) safeSet(BUY_NOW_KEY, JSON.stringify(item));
    else clearBuyNow();
  }

  function getBuyNow() {
    return normalizeItems([safeParse(safeGet(BUY_NOW_KEY), null)])[0] || null;
  }

  function clearBuyNow() {
    safeRemove(BUY_NOW_KEY);
  }

  window.Cart = {
    read: readCart,
    write: writeCart,
    add,
    remove,
    updateQuantity,
    clear,
    count,
    setBuyNow,
    getBuyNow,
    clearBuyNow,
  };
})();
