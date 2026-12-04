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

for (const width of [961, 1440]) {
  test(`uses in-app controls at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/welfare');
    await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
    await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
    const status = page.getByRole('combobox', { name: 'Payment status' });

    await status.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await status.press('End');
    await status.press('Escape');
    await expect(status).toBeFocused();
    await expect(status).toHaveText('All payments');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await status.click();
    await page.getByRole('option', { name: 'Paid', exact: true }).click();
    await expect(status).toHaveText('Paid');
    await status.click();
    await page.screenshot({ path: `test-results/app-controls-${width}.png`, fullPage: true });
    await status.press('Escape');
    await status.click();
    await page.getByRole('option', { name: 'All payments', exact: true }).click();
    await page
      .getByRole('button', { name: /^Mark as paid:/ })
      .first()
      .click();
    const paymentDialog = page.getByRole('dialog', { name: 'Record support payment' });

    await expect(paymentDialog).toBeVisible();
    await paymentDialog.getByRole('button', { name: 'Open calendar', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Calendar', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await paymentDialog.getByRole('button', { name: 'Cancel' }).click();
  });
}

test('calendar period selection updates the report URL through the in-app menu', async ({
  page
}) => {
  await page.goto('/reports?period=month&date=2026-10-11');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
  const period = page.getByRole('combobox', { name: 'Reporting period' });

  await period.click();
  await page.getByRole('option', { name: 'Calendar week' }).click();
  await expect(page).toHaveURL(/period=week&date=2026-10-11/);
  await expect(period).toHaveText('Calendar week');
});

test('custom welfare dropdown-only edits trigger the unsaved guard', async ({ page }) => {
  await page.goto('/welfare/new');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Repeat', exact: true }).click();
  await page.getByRole('option', { name: 'Weekly', exact: true }).click();
  await page.getByRole('link', { name: 'Cancel', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Leave without saving?' });

  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('combobox', { name: 'Repeat', exact: true })).toHaveText('Weekly');
  await page.getByRole('combobox', { name: 'Support type' }).click();
  await page.getByRole('option', { name: 'Emergency assistance', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Repeat', exact: true })).toHaveCount(0);
});

test('keeps desktop breadcrumbs calm', async ({ page }) => {
  await page.goto('/people/kojo-boateng/edit');
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  const earlierAncestor = breadcrumb.locator('li.breadcrumb-ancestor');

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(earlierAncestor).toBeVisible();
  await expect(
    breadcrumb.getByRole('link', { name: 'People & Membership', exact: true })
  ).toBeVisible();

  await page.goto('/people/add');
  const singleParent = page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'People & Membership', exact: true });

  await expect(singleParent).toHaveCSS('border-top-width', '0px');
});
