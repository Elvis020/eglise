import { expect, test } from '@playwright/test';

const session = {
  administrator: { email: 'admin@eglise.test', name: 'Ama Owusu' },
  churchName: 'Eglise',
  signedIn: true,
  version: 1
};

for (const route of [
  '/login',
  '/signup',
  '/people',
  '/welfare',
  '/reports',
  '/home-v2/finance/offering?period=month',
  '/missing-page'
]) {
  test(`shows only the desktop notice on ${route} at phone and boundary widths`, async ({
    page
  }) => {
    if (route !== '/login' && route !== '/signup') {
      await page.addInitScript((value) => {
        localStorage.setItem('eglise-prototype-session-v1', JSON.stringify(value));
        sessionStorage.setItem('eglise-v2-active-role', 'owner');
      }, session);
    }

    for (const width of [320, 390, 960]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(route);
      const notice = page.getByRole('dialog', { name: 'Desktop required' });

      await expect(notice).toBeVisible();
      expect(await notice.boundingBox()).toEqual({ x: 0, y: 0, width, height: 844 });
      await expect(page.getByRole('heading')).toHaveText(['Desktop required']);
      await expect(page.getByRole('button')).toHaveCount(0);
      await expect(page.getByRole('link')).toHaveCount(0);
      await page.keyboard.press('Escape');
      await expect(notice).toBeVisible();
    }
  });
}

test('restores the application at 961px after the 960px notice', async ({ page }) => {
  await page.addInitScript((value) => {
    localStorage.setItem('eglise-prototype-session-v1', JSON.stringify(value));
  }, session);
  await page.setViewportSize({ width: 960, height: 844 });
  await page.goto('/people');
  await expect(page.getByRole('heading', { name: 'Desktop required' })).toBeVisible();
  await page.setViewportSize({ width: 961, height: 844 });
  await expect(page.getByRole('heading', { name: 'Desktop required' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'People directory' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toBeVisible();
});

test('preserves a draft and open native dialog through shrinking, Escape, and widening', async ({
  page
}) => {
  await page.addInitScript((value) => {
    localStorage.setItem('eglise-prototype-session-v1', JSON.stringify(value));
  }, session);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/welfare/new?category=recurring-support#draft');
  const name = page.getByLabel('Support name');

  await name.fill('Keep this draft');
  await page.getByRole('link', { name: 'Cancel', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Leave without saving?' });
  const keepEditing = confirmation.getByRole('button', { name: 'Keep editing' });

  await expect(confirmation).toBeVisible();
  await keepEditing.focus();
  await expect(keepEditing).toBeFocused();
  await page.setViewportSize({ width: 960, height: 844 });
  const notice = page.getByRole('dialog', { name: 'Desktop required' });

  await expect(notice).toBeVisible();
  await expect(confirmation).toBeHidden();
  await page.keyboard.press('Tab');
  await expect
    .poll(() =>
      notice.evaluate(
        (element) =>
          document.activeElement === document.body || element.contains(document.activeElement)
      )
    )
    .toBe(true);
  await page.keyboard.press('Escape');
  await expect(notice).toBeVisible();
  await page.setViewportSize({ width: 961, height: 900 });
  await expect(confirmation).toBeVisible();
  await expect(keepEditing).toBeFocused();
  await keepEditing.click();
  await expect(name).toHaveValue('Keep this draft');
  await expect(page).toHaveURL(/\/welfare\/new\?category=recurring-support#draft$/);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  for (const route of ['/login', '/people', '/offline.html']) {
    test(`shows the notice on first render at 960px for ${route}`, async ({ page }) => {
      await page.setViewportSize({ width: 960, height: 844 });
      await page.goto(route);
      await expect(page.getByRole('heading')).toHaveText(['Desktop required']);
      await expect(page.getByRole('link')).toHaveCount(0);
      await expect(page.getByRole('button')).toHaveCount(0);
    });
  }
});

test('shows the offline explanation at desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 961, height: 844 });
  await page.goto('/offline.html');
  await expect(page.getByRole('heading', { name: 'Desktop required' })).toBeHidden();
  await expect(page.getByRole('heading', { name: 'This pilot needs a connection' })).toBeVisible();
});
