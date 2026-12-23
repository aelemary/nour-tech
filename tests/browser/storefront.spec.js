const { test, expect } = require('@playwright/test');
const { products } = require('../fixtures');

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
});

test('home, keyboard product navigation and add-to-cart work without catalog refetches', async ({ page }) => {
  const errors = [];
  const apiRequests = [];
  await page.route('**/api/product-views/*', route => {
    expect(route.request().method()).toBe('POST');
    return route.fulfill({ json: { mode: 'boosted', value: 4312 } });
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', req => { if (req.url().includes('/api/products')) apiRequests.push(req.url()); });
  await page.goto('/');
  const product = page.locator('.product-title a').filter({ hasText: 'Studio 16' });
  await expect(product).toBeVisible();
  await expect(page.locator('.product-card').filter({ has: product }).locator('.product-card-views')).toHaveText(/^Views · [\d,]+$/);
  await product.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toHaveText('Test Laptop & Studio');
  await expect(page.locator('#product-view-count')).toHaveText('Views · 4,312');
  const price = await page.locator('.detail-price').boundingBox();
  const buy = await page.locator('[data-buy-now]').boundingBox();
  expect(buy.y - (price.y + price.height)).toBeLessThan(60);
  // The price and buttons are on the first screen, phones included.
  expect(buy.y + buy.height).toBeLessThan(page.viewportSize().height);
  await page.locator('[data-add-cart]').click();
  await expect(page.locator('#cart-count')).toHaveText('1');
  expect(apiRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('search, category and brand filters remain interactive', async ({ page }) => {
  await page.goto('/');
  await page.locator('#header-search input').fill('graphics');
  await page.locator('#header-search button').click();
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await expect(page.locator('.product-title a')).toHaveText('GPU 16');
  await page.goto('/category.html?type=laptop');
  await expect(page.locator('.product-title a')).toHaveCount(2);
  const filterSummary = page.locator('.filter-disclosure summary');
  if (await filterSummary.isVisible()) {
    await expect(page.locator('.filter-disclosure')).not.toHaveAttribute('open');
    await filterSummary.click();
  }
  await page.locator('#filter-brands input').first().check();
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await page.locator('#clear-filters').click();
  await expect(page.locator('.product-title a')).toHaveCount(2);
});

test('header keyword search reaches all categories from a filtered catalog', async ({ page }) => {
  await page.goto('/en/laptops?brand=Example');
  await page.locator('#header-search input').fill('card grapihcs');
  await page.locator('#header-search button').click();
  await expect(page).toHaveURL(/\/en\/catalog\?search=/);
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await expect(page.locator('.product-title a')).toHaveText('GPU 16');
});

test('catalog and product content remain readable with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/category.html?type=gpu`);
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await expect(page.locator('.product-title a')).toHaveText('GPU 16');
  await expect(page.locator('.product-card-views')).toHaveText(/^Views · [\d,]+$/);
  await page.goto(`${baseURL}/laptop.html?id=${products[0].id}`);
  await expect(page.locator('h1')).toHaveText('Test Laptop & Studio');
  await expect(page.locator('.detail-price')).toContainText('35,000');
  await expect(page.locator('.detail-specs')).toContainText('Intel Core i7');
  await expect(page.locator('#product-view-count')).toHaveText(/^Views · [\d,]+$/);
  await context.close();
});

test('hard drives can be browsed from the full catalog and added to the cart', async ({ page }) => {
  await page.goto('/');
  const catalog = page.locator('#site-nav');
  const menu = page.locator('.nav-toggle');
  if (await menu.isVisible()) await menu.click();
  await catalog.getByRole('link', { name: 'All products', exact: true }).click();
  await page.locator('#catalog-categories').getByRole('link', { name: 'Hard Drives', exact: true }).click();
  await expect(page.locator('.product-title a')).toHaveText('Fixture external hard drive');
  await page.locator('.product-title a').click();
  await expect(page.locator('.breadcrumbs').getByRole('link', { name: 'Hard Drives' })).toBeVisible();
  await expect(page.locator('.detail-specs')).toContainText('4 TB');
  await page.locator('[data-add-cart]').click();
  await expect(page.locator('#cart-count')).toHaveText('1');
});

test('phones get a sticky buy bar once the main buttons scroll away', async ({ page, isMobile }) => {
  test.skip(!isMobile);
  await page.goto(`/laptop.html?id=${products[0].id}`);
  const bar = page.locator('[data-buy-bar]');
  await expect(bar).toBeHidden();
  await page.locator('.store-footer').scrollIntoViewIfNeeded();
  await expect(bar).toBeVisible();
  await bar.getByRole('button').click();
  await expect(page.locator('#cart-count')).toHaveText('1');
});

test('checkout adds delivery to the total and sends the chosen payment', async ({ page }) => {
  let sent;
  await page.route('**/api/orders', route => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 201, json: { id: 'fixture-12345678', phone: '01012345678', email: '', paymentMethod: 'instapay' } });
  });
  await page.goto(`/laptop.html?id=${products[0].id}`);
  await page.locator('[data-buy-now]').click();
  await expect(page.locator('#checkout-total')).toHaveText('EGP 35,000');
  await page.getByLabel('Governorate').selectOption('Alexandria');
  await expect(page.locator('#checkout-delivery')).toHaveText('EGP 200');
  await expect(page.locator('#checkout-submit-total')).toHaveText('EGP 35,200');
  await page.getByLabel('Full name').fill('Fixture Customer');
  await page.getByLabel('Phone / WhatsApp').fill('123');
  await page.getByLabel('Delivery address').fill('Street 1');
  await page.getByText('InstaPay', { exact: true }).last().click();
  await page.locator('#checkout-submit').click();
  await expect(page.locator('#phone-error')).toBeVisible();
  expect(sent).toBeUndefined();
  await page.getByLabel('Phone / WhatsApp').fill('01012345678');
  await page.locator('#checkout-submit').click();
  await expect(page.locator('#checkout-success')).toBeVisible();
  expect(sent).toMatchObject({ governorate: 'Alexandria', paymentMethod: 'instapay' });
  await expect(page.locator('#success-total')).toHaveText('EGP 35,200');
});

test('a search with no match offers WhatsApp and other products', async ({ page }) => {
  await page.goto('/en/catalog?search=mouse');
  await expect(page.locator('#category-empty')).toContainText('mouse');
  await expect(page.locator('#category-empty .product-card').first()).toBeVisible();
  await expect(page.locator('#category-empty [data-whatsapp-link]')).toHaveAttribute('href', /wa\.me.*mouse/);
});

test('cart quantities change with the stepper', async ({ page }) => {
  await page.addInitScript(id => localStorage.setItem('nourtech-cart', JSON.stringify([{ id, quantity: 1 }])), products[0].id);
  await page.goto('/cart.html');
  await page.locator('[data-step="1"]').click();
  await expect(page.locator('.stepper output')).toHaveText('2');
  await expect(page.locator('#cart-total')).toHaveText('EGP 70,000');
  await expect(page.locator('#cart-count')).toHaveText('2');
});

test('responsive home and Arabic mode do not overflow and guide answers expand', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.locator('#buying-guide summary').first().click();
  await expect(page.locator('#buying-guide details').first()).toHaveAttribute('open', '');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('home-en.png'), fullPage: true });
  await page.locator('[data-language-toggle]').first().click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#buying-guide-title')).toHaveText('اختار الجهاز اللي يناسب يومك.');
  await page.screenshot({ path: testInfo.outputPath('home-ar.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('Arabic storefront menu highlights the category and groups the account links', async ({ page }) => {
  await page.goto('/category.html?type=laptop&lang=ar');
  const toggle = page.locator('.nav-toggle');
  const mobile = await toggle.isVisible();
  if (mobile) {
    await toggle.click();
    await expect(toggle).toHaveText('إغلاق');
  }
  const nav = page.locator('#site-nav');
  const category = nav.getByRole('link', { name: 'لابات', exact: true });
  await expect(category).toHaveAttribute('aria-current', 'page');
  await expect(category).toHaveCSS('text-align', 'start');
  const account = nav.locator('.nav-account-menu');
  await expect(account.getByRole('link', { name: 'دخول' })).toBeHidden();
  await account.locator('summary').click();
  await expect(account.getByRole('link', { name: 'دخول' })).toBeVisible();
  await expect(account.getByRole('link', { name: 'اعمل حساب' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(account).not.toHaveAttribute('open');
  await expect(account.locator('summary')).toBeFocused();
});

test('corrupt saved cart does not break product rendering', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nourtech-cart', '{}'));
  await page.goto(`/laptop.html?id=${products[0].id}`);
  await page.locator('[data-add-cart]').click();
  await expect(page.locator('#cart-count')).toHaveText('1');
});

test('long filter lists scroll within the sticky panel and brand marks remain accessible', async ({ page }, testInfo) => {
  const brands = [
    'ADATA', 'AMD', 'ASUS', 'Acer', 'Addlink', 'Amd Radeon', 'Apacer', 'Crucial',
    'DELL', 'HIKSEMI', 'HP', 'Intel', 'Kingston', 'LENOVO', 'Lexar', 'MSI',
    'NVIDIA GeForce', 'Ramos', 'Samsung', 'SanDisk', 'Timetec', 'Transcend',
    'TwinMOS', 'Western Digital', 'Example',
  ];
  await page.route('**/en/laptops', async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/(<script id="catalog-data" type="application\/json">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
      const products = JSON.parse(json);
      const base = products[0];
      const more = Array.from({ length: 40 }, (_, i) => ({
        ...base, id: 'filter-fixture-' + i, title: 'Fixture laptop ' + i,
        company: { name: brands[i % brands.length] },
        facets: { cpu: 'Intel Core i7 ' + (10000 + i), memory: i + ' GB' },
      }));
      return open + JSON.stringify([...products, ...more]) + close;
    });
    await route.fulfill({ response, body });
  });
  await page.goto('/en/laptops');
  const disclosure = page.locator('.filter-disclosure');
  const summary = disclosure.locator('summary');
  const mobile = await summary.isVisible();
  if (mobile) await summary.click();
  const form = page.locator('#catalog-filters');
  const panel = page.locator('.category-filter-panel');
  const clear = page.locator('#clear-filters');
  await expect.poll(() => form.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
  const asus = form.getByRole('checkbox', { name: 'ASUS', exact: true });
  await expect(asus).toBeAttached();
  await expect(asus.locator('..').locator('img')).toHaveAttribute('src', '/brands/asus.svg');
  await expect.poll(() => asus.locator('..').locator('img').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true);
  for (const brand of brands.filter(name => name !== 'Example')) {
    const checkbox = form.getByRole('checkbox', { name: brand, exact: true });
    const logo = checkbox.locator('..').locator('img');
    await expect.poll(() => logo.evaluate(img => img.complete && img.naturalWidth > 0), { message: brand }).toBe(true);
  }
  await expect(form.getByRole('checkbox', { name: 'Example', exact: true })).toBeAttached();
  await page.evaluate(() => window.scrollTo(0, 1000));
  await expect.poll(async () => (await panel.boundingBox()).y).toBeLessThan(25);
  await page.screenshot({ path: testInfo.outputPath('filters-brands.png') });
  await form.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect.poll(() => form.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
  await expect(clear).toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath('filters-scrolled.png') });
  await asus.check();
  await expect.poll(() => new URL(page.url()).searchParams.get('brand')).toBe('ASUS');
  await clear.click();
  await expect(asus).not.toBeChecked();
  if (mobile) {
    await summary.click();
    await expect(disclosure).not.toHaveAttribute('open');
    await expect(summary).toBeInViewport();
  }
});

test('home banner slides change and product rows scroll sideways', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('THE LOWEST PRICES IN EGYPT.');
  await page.locator('[data-dot]').nth(1).click();
  await expect(page.locator('[data-slide]').nth(1)).toBeVisible();
  await expect(page.locator('[data-slide]').first()).toBeHidden();
  const rail = page.locator('[data-rail]').first();
  await rail.locator('[data-rail-track]').evaluate(track => { for (let i = 0; i < 7; i += 1) track.append(track.firstElementChild.cloneNode(true)); track.style.width = '90%'; });
  await rail.locator('[data-rail-step="1"]').click();
  await expect.poll(() => rail.locator('[data-rail-track]').evaluate(track => track.scrollLeft)).toBeGreaterThan(50);
});

test('categories stay on one line that scrolls sideways', async ({ page }) => {
  await page.goto('/');
  const track = page.locator('#category-tiles');
  await track.evaluate(node => { while (node.children.length < 10) node.append(node.firstElementChild.cloneNode(true)); });
  const tops = await track.evaluate(node => new Set([...node.children].map(tile => Math.round(tile.getBoundingClientRect().top))).size);
  expect(tops).toBe(1);
  expect(await track.evaluate(node => node.scrollWidth > node.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
