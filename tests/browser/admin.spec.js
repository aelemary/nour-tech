const { test, expect } = require('@playwright/test');

test('admin can filter inventory, edit laptop specs, and remove a listing while keeping its order', async ({ page }) => {
  const brand = { id: 'fixture-brand', name: 'Example' };
  const laptop = {
    id: 'fixture-laptop', type: 'laptop', companyId: brand.id, company: brand,
    title: 'Fixture Studio 16', price: 35000, currency: 'EGP', warranty: 1,
    images: ['/hero-laptop-studio.webp'],
  };
  const gpu = { ...laptop, id: 'fixture-gpu', title: 'Fixture graphics card', type: 'gpu' };
  const admin = { id: 'fixture-admin', role: 'admin', username: 'admin' };
  let patch;
  let deleteCount = 0;

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === '/api/auth/me') return route.fulfill({ json: { authenticated: true, user: admin } });
    if (path === '/api/companies') return route.fulfill({ json: [brand] });
    if (path === '/api/users') return route.fulfill({ json: [admin] });
    if (path === '/api/orders') return route.fulfill({ json: [{
      id: 'ordered-fixture', status: 'pending', createdAt: '2026-12-06T12:00:00Z',
      items: [{ productId: laptop.id, productTitle: laptop.title, product: laptop, quantity: 2, unitPrice: 35000 }],
    }] });
    if (path === '/api/products') return route.fulfill({ json: [laptop, gpu] });
    if (path === '/api/products/fixture-laptop' && request.method() === 'PATCH') {
      patch = request.postDataJSON();
      Object.assign(laptop, patch);
      return route.fulfill({ json: laptop });
    }
    if (path === '/api/products/fixture-laptop' && request.method() === 'DELETE') {
      deleteCount += 1;
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({ status: 404 });
  });
  page.on('dialog', (dialog) => dialog.accept());
  await page.goto('/admin.html');

  const laptopRow = page.getByRole('row').filter({ hasText: laptop.title });
  await expect(laptopRow).toBeVisible();
  await page.getByRole('combobox', { name: 'Category', exact: true }).selectOption('laptop');
  await expect(page.getByText(gpu.title)).toHaveCount(0);
  await page.getByLabel('Search inventory').fill('Studio');
  await expect(laptopRow.getByText('1 photo')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await laptopRow.getByRole('button', { name: 'Edit' }).click();
  const editor = page.getByRole('dialog', { name: 'Edit listing' });
  await expect(editor).toBeVisible();
  const category = editor.getByRole('combobox', { name: 'Category', exact: true });
  await expect(category).toBeDisabled();
  await expect(category).toHaveValue('laptop');
  await editor.getByRole('textbox', { name: 'Graphics', exact: true }).fill('RTX 5060 8GB');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(editor).toBeHidden();
  expect(patch).toEqual({ gpu: 'RTX 5060 8GB' });

  await laptopRow.getByRole('button', { name: 'Edit' }).click();
  await editor.getByRole('combobox', { name: 'Stock', exact: true }).selectOption('Out of stock');
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(editor).toBeHidden();
  expect(patch).toEqual({ availability: 'Out of stock' });

  await laptopRow.getByRole('button', { name: 'Remove' }).click();
  await expect(page.locator('#admin-status')).toContainText('Removed Fixture Studio 16');
  await expect(laptopRow).toHaveCount(0);
  expect(deleteCount).toBe(1);
  await page.getByRole('button', { name: 'Orders' }).click();
  const orders = page.locator('#orders-body');
  await expect(orders.getByText(laptop.title)).toBeVisible();
  await expect(orders.getByText('Listing removed')).toBeVisible();
});
