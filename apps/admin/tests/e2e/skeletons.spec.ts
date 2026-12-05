import { expect, test, type Page } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

async function holdRouteData(page: Page, pathname: string) {
  let release = () => {};
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });

  await page.route(`**${pathname}/__data.json*`, async (route) => {
    await pending;
    await route.continue();
  });

  return release;
}

test('shows the sign-in placeholder during a slow authentication transition', async ({ page }) => {
  const release = await holdRouteData(page, '/login');

  await page.goto('/signup');
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(page.getByLabel('Full name')).toHaveAttribute('aria-invalid', 'true');

  try {
    await page.getByRole('link', { name: 'Sign in', exact: true }).click();
    const loader = page.locator('[data-skeleton="/login"]');

    await expect(loader).toBeVisible();
    await expect(loader.locator('.auth-panel-bones')).toBeVisible();
    await expect(page.getByRole('main')).toHaveAttribute('id', 'loading-content');
    await expect(page.locator('.skip-link')).toHaveAttribute('href', '#loading-content');
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Desktop required' })).toHaveCount(0);
  } finally {
    release();
  }

  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await expect(page.locator('.route-skeleton-navigation')).toHaveCount(0);
});
