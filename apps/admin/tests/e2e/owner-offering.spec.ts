import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T14:00:00Z'));
  await page.addInitScript(() => {
    localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'owner@eglise.test', name: 'Pilot owner' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
    sessionStorage.setItem('eglise-v2-active-role', 'owner');
  });
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 1024, height: 800 }
]) {
  test(`owner can search and dismiss offering details at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/home-v2/finance/offering?period=month&date=2026-12-13');
    await page.getByLabel('Search offerings').fill('Akan hall first service');

    const trigger = page.getByRole('button', { name: 'First service Akan', exact: true });

    await expect(trigger).toHaveCount(1);
    await trigger.click();
    await expect(page.getByRole('dialog', { name: 'First service Akan' })).toContainText(
      'Akan hall first service.'
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}
