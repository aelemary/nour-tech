const { test, expect } = require('@playwright/test');

for (const lang of ['en', 'ar']) {
  test(`laptop price sort and manual selection (${lang})`, async ({ page }) => {
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    // Add a second priced laptop to the server bootstrap fixture for the client sorting checks.
    await page.route('**/' + lang + '/laptops*', async route => {
      const response = await route.fetch();
      const html = await response.text();
      const body = html.replace(/(<script[^>]+id="catalog-data"[^>]*>)([\s\S]*?)(<\/script>)/, (_, open, data, close) => {
        const items = JSON.parse(data);
        items.push({ ...items[0], id: '77777777-7777-4777-8777-777777777777', title: 'Expensive fixture laptop', shortName: 'Expensive fixture laptop', cardTitle: 'Expensive fixture laptop', price: 90000 });
        return open + JSON.stringify(items).replace(/</g, '\\u003c') + close;
      });
      await route.fulfill({ response, body });
    });
    await page.goto('/' + lang + '/laptops');
    const sort = page.locator('#laptop-sort');
    const prices = page.locator('#category-results .product-price');
    await expect(sort).toHaveValue('price-desc');
    await expect(prices.first()).toContainText('90,000');
    await sort.selectOption('price-asc');
    await expect(prices.first()).toContainText('35,000');
    await expect(prices.nth(1)).toContainText('90,000');
    await page.reload();
    await expect(sort).toHaveValue('price-asc');
    await expect(prices.first()).toContainText('35,000');
    await sort.selectOption('price-desc');
    await expect(prices.first()).toContainText('90,000');
    await page.goto('/' + lang + '/components');
    await expect(sort).toBeHidden();
  });
}
