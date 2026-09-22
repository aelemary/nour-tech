const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
function cart(raw, blocked = false) {
  const storage = new Map([['nourtech-cart', raw]]);
  const context = { window: {}, console: { error() {} }, localStorage: {
    getItem(key) { if (blocked) throw new Error('blocked'); return storage.get(key); },
    setItem(key, value) { if (blocked) throw new Error('blocked'); storage.set(key, value); },
    removeItem(key) { if (blocked) throw new Error('blocked'); storage.delete(key); },
  } };
  vm.runInNewContext(fs.readFileSync('public/cart-storage.js', 'utf8'), context);
  return context.window.Cart;
}
test('malformed or wrong-shaped persisted carts do not crash storefront startup', () => {
  for (const raw of ['bad JSON', '{}', 'null', '42', '"string"']) assert.equal(cart(raw).count(), 0);
});
test('normalizes duplicates, strings and invalid entries', () => {
  const c = cart(JSON.stringify([null, {}, { id: 'x', quantity: '2' }, { id: 'x', quantity: 3 }, { id: 'y', quantity: -1 }]));
  assert.equal(c.count(), 5);
  assert.equal(c.read().length, 1);
});
test('add, update and remove preserve bounded positive integer quantities', () => {
  const c = cart('[]');
  c.add('a', 1000); assert.equal(c.count(), 99);
  c.add('b', '2'); c.add('c', -3); c.add('', 2); assert.equal(c.count(), 101);
  c.updateQuantity('a', 0.1); assert.equal(c.read()[0].quantity, 1);
  c.updateQuantity('b', 0); assert.equal(c.count(), 1);
  c.remove('a'); assert.equal(c.count(), 0);
});
test('blocked storage retains a usable in-memory cart and buy-now flow', () => {
  const c = cart(null, true);
  c.add('a', 2); assert.equal(c.count(), 2);
  c.setBuyNow('b', 200); assert.equal(c.getBuyNow().quantity, 99);
  c.setBuyNow('b', -1); assert.equal(c.getBuyNow(), null);
  c.clear(); assert.equal(c.count(), 0);
});
