import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'admin@eglise.test', name: 'Ama Owusu' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
  });
});

test('keeps resources staff-curated while allowing an existing link to be recorded', async ({
  page
}) => {
  await page.goto('/resources');

  await expect(page.getByRole('link', { name: 'Resources' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(page.getByRole('heading', { name: 'Staff curation only, for now' })).toBeVisible();
  await expect(
    page.getByText('Eglise does not replace the church’s Telegram or WhatsApp channels.')
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No resources have been added' })).toBeVisible();

  await page.getByRole('link', { name: 'Add resource' }).first().click();
  await expect(page.getByLabel(/Short note/)).toHaveCSS('resize', 'none');
  await page.getByLabel('Title').fill('Sunday teaching notes');
  await page.getByLabel('Existing link').fill('https://t.me/eglise-test');
  await page.getByRole('button', { name: 'Add resource' }).click();

  await expect(page).toHaveURL(/\/resources$/);
  await expect(page.getByRole('cell', { name: 'Church note' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open link' })).toHaveAttribute(
    'href',
    'https://t.me/eglise-test'
  );
});

test('keeps the resource register within a narrow desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/resources');

  await expect(page.getByRole('heading', { name: 'Shared material, easy to find.' })).toBeVisible();
  const layout = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth
  }));

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
});
