import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 320, height: 667 },
  { width: 390, height: 844 },
  { width: 960, height: 740 },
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

    let releaseResponse = () => {};
    const responseGate = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });

    await page.route('**/settings/__data.json*', async (route) => {
      await responseGate;
      await route.continue();
    });
    await page.goto('/people');
    await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

    try {
      const navigation = page.locator(
        viewport.width <= 960 ? '.mobile-bottom-navigation' : '.sidebar'
      );

      await navigation.locator('a[href="/settings"]').click();
      const loader = page.locator('.route-skeleton-navigation');

      await expect(loader).toBeVisible();
      await expect(loader).toHaveAttribute('aria-busy', 'true');
      await expect(loader.locator('a, button, input')).toHaveCount(0);
      expect(
        await loader.evaluate((element) => {
          const root = document.documentElement;
          const bounds = element.getBoundingClientRect();
          const bottomNav = document.querySelector('.mobile-bottom-navigation');
          const bottom =
            bottomNav?.getBoundingClientRect().top || document.documentElement.clientHeight;

          return {
            documentFits:
              root.scrollHeight <= root.clientHeight && root.scrollWidth <= root.clientWidth,
            loaderFits: bounds.right <= root.clientWidth && bounds.bottom <= bottom + 1
          };
        })
      ).toEqual({ documentFits: true, loaderFits: true });
    } finally {
      releaseResponse();
    }

    await expect(page).toHaveURL(/\/settings/);
    await expect(page.locator('.route-skeleton-navigation')).toHaveCount(0);
    await expect(page.locator('.settings-page')).toBeVisible();
  });
}
