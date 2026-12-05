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

test('role changes respect an unsaved person entry', async ({ page }) => {
  await page.goto('/people/add');
  await page.getByLabel('Full name').fill('Esi Addo');

  const switchRole = page.getByRole('button', { name: 'Switch role, currently Admin' });

  await switchRole.click();
  await page.getByRole('option', { name: 'Owner', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Leave unsaved entry?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(switchRole).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Esi Addo');
  await expect(page).toHaveURL(/\/people\/add$/);

  await switchRole.click();
  await page.getByRole('option', { name: 'Owner', exact: true }).click();
  await page.getByRole('button', { name: 'Discard entry' }).click();
  await expect(page).toHaveURL(/\/reports\/sunday$/);
  await expect(page.getByRole('button', { name: 'Switch role, currently Owner' })).toBeVisible();
});

test('switches role when its landing page is already open', async ({ page }) => {
  await page.goto('/reports/sunday');
  await page.getByRole('button', { name: 'Switch role, currently Admin' }).click();
  await page.getByRole('option', { name: 'Owner', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Switch role, currently Owner' })).toBeVisible();
  await expect(page).toHaveURL(/\/reports\/sunday$/);
});
