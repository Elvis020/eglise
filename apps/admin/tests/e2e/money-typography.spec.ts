import { expect, test, type Page } from '@playwright/test';

async function expectRegularAmounts(page: Page) {
  const amounts = page.locator('main .money-value:visible, dialog[open] .money-value:visible');

  await expect(amounts.first()).toBeVisible();
  const styles = await amounts.evaluateAll((elements) =>
    elements.map((element) => {
      const { fontFamily, fontWeight } = getComputedStyle(element);

      return { fontFamily, fontWeight };
    })
  );

  for (const style of styles) {
    expect(style.fontFamily).toContain('Iowan Old Style');
    expect(style.fontWeight).toBe('400');
  }
}

for (const role of ['owner', 'admin']) {
  test(`${role} sees regular display figures throughout finance`, async ({ page }) => {
    await page.addInitScript((role) => {
      localStorage.setItem(
        'eglise-prototype-session-v1',
        JSON.stringify({
          administrator: { email: 'finance@example.test', name: 'Finance tester' },
          churchName: 'Eglise',
          signedIn: true,
          version: 1
        })
      );
      sessionStorage.setItem('eglise-v2-active-role', role);
    }, role);
    await page.clock.setFixedTime(new Date('2026-12-13T14:00:00Z'));

    if (role === 'owner') {
      await page.goto('/home-v2/reports/mid-week');
      await expectRegularAmounts(page);
    }

    await page.goto('/home-v2/finance/offering');
    await expectRegularAmounts(page);
    await page.getByRole('button', { name: 'First service Akan', exact: true }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectRegularAmounts(page);

    await page.goto('/home-v2/finance/welfare');
    await page.locator('main details summary').first().click();
    await expectRegularAmounts(page);

    if (role === 'admin') {
      await page.goto('/home-v2/finance/offering/new');
      await expectRegularAmounts(page);
      await page.goto('/welfare/new');
      await expectRegularAmounts(page);
      await page.goto('/welfare');
      await expectRegularAmounts(page);
    }
  });
}
