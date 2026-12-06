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
  const product = page.locator('.product-title a').filter({ hasText: 'Test Laptop & Studio' });
  await expect(product).toBeVisible();
  await product.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('h1')).toHaveText('Test Laptop & Studio');
  await expect(page.locator('#product-view-count')).toHaveText('Popularity score · 4,312');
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
  await expect(page.locator('.product-title a')).toHaveText('Test Graphics Card');
  await page.goto('/category.html?type=laptop');
  await expect(page.locator('.product-title a')).toHaveCount(2);
  await page.locator('#filter-brands input').first().check();
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await page.locator('#clear-filters').click();
  await expect(page.locator('.product-title a')).toHaveCount(2);
});

test('catalog and product content remain readable with JavaScript disabled', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/category.html?type=gpu`);
  await expect(page.locator('.product-title a')).toHaveCount(1);
  await expect(page.locator('.product-title a')).toHaveText('Test Graphics Card');
  await page.goto(`${baseURL}/laptop.html?id=${products[0].id}`);
  await expect(page.locator('h1')).toHaveText('Test Laptop & Studio');
  await expect(page.locator('.detail-price')).toContainText('35,000');
  await expect(page.locator('.server-specs')).toContainText('Intel Core i7');
  await context.close();
});

test('reduced motion stops autoplay and manual slide controls remain usable', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('[data-hero-pause]')).toHaveAttribute('aria-pressed', 'true');
  await page.clock.install();
  await page.clock.fastForward(14000);
  await expect(page.locator('[data-hero-slide]').nth(0)).toBeVisible();
  await page.locator('[data-hero-next]').click();
  await expect(page.locator('[data-hero-slide]').nth(1)).toBeVisible();
  await expect(page.locator('[data-hero-dot="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('h1')).toBeVisible();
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

test('corrupt saved cart does not break product rendering', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('nourtech-cart', '{}'));
  await page.goto(`/laptop.html?id=${products[0].id}`);
  await page.locator('[data-add-cart]').click();
  await expect(page.locator('#cart-count')).toHaveText('1');
});
