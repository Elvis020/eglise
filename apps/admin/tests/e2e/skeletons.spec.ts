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

for (const viewport of [
  { width: 961, height: 768 },
  { width: 1024, height: 620 },
  { width: 1440, height: 900 }
]) {
  test(`fits a slow route transition within ${viewport.width} × ${viewport.height}`, async ({
    page
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      localStorage.setItem(
        'eglise-prototype-session-v1',
        JSON.stringify({
          administrator: { email: 'admin@eglise.test', name: 'Ama Owusu' },
          churchName: 'Eglise',
          signedIn: true,
          version: 1
        })
      );
    });

    const releaseResponse = await holdRouteData(page, '/settings');

    await page.goto('/people?view=classic');
    await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

    try {
      await page.locator('.sidebar a[href="/settings"]').click();
      const loader = page.locator('.route-skeleton-navigation');

      await expect(loader).toBeVisible();
      await expect(loader).toHaveAttribute('aria-busy', 'true');
      await expect(loader.locator('a, button, input')).toHaveCount(0);
      await expect(page.getByRole('status').filter({ hasText: 'Loading settings' })).toHaveCount(1);
      expect(
        await loader.evaluate((element) => {
          const root = document.documentElement;
          const bounds = element.getBoundingClientRect();
          const lines = [...element.querySelectorAll('.heading-bones .bone')].map((line) =>
            line.getBoundingClientRect()
          );

          return {
            documentFits:
              root.scrollHeight <= root.clientHeight && root.scrollWidth <= root.clientWidth,
            loaderFits: bounds.right <= root.clientWidth && bounds.bottom <= root.clientHeight + 1,
            separated:
              lines.length === 3 &&
              lines.every(
                (line, index) =>
                  line.width > 0 &&
                  line.height > 0 &&
                  (index === 0 || line.top - lines[index - 1].bottom >= 8)
              )
          };
        })
      ).toEqual({ documentFits: true, loaderFits: true, separated: true });
    } finally {
      releaseResponse();
    }

    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator('.route-skeleton-navigation')).toHaveCount(0);
    await expect(page.locator('.settings-page')).toBeVisible();
  });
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
