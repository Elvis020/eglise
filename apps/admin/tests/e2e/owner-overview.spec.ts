import { expect, test } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/node';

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

test('drills from a Sunday report into the facilitator entry and back to the reporting period', async ({
  page
}) => {
  const report = '/home-v2/reports/sunday?period=week&date=2026-12-13';

  await page.goto(report);
  await expect(page.getByText('First Timers class', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'First service English', exact: true }).first().click();
  const drawer = page.getByRole('dialog');

  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'First service English' })).toBeVisible();
  await drawer.getByRole('button', { name: 'Close attendance details' }).click();
  await expect(page.getByRole('link', { name: 'Record attendance' })).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page).toHaveURL((url) => url.pathname + url.search === report);
});

test('reviews a school cohort on a narrow desktop while keeping individual records restricted', async ({
  page
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/home-v2/schools/healing?period=month&date=2026-12-13');
  await page.getByRole('link', { name: 'Cohort 2026-Q4' }).click();
  await expect(page.getByRole('heading', { name: 'Cohort progress' })).toBeVisible();
  await expect(page.getByText('Kwesi Boateng')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page).toHaveURL(/period=month&date=2026-12-13$/);
  await page.goto('/home-v2/schools/healing/participants/school-hd-1');
  await expect(page.getByRole('heading', { name: 'Kwesi Boateng' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Back to Healing/ })).toBeVisible();
});

test('reflects facilitator changes in the owner cohort summary in the same session', async ({
  page
}) => {
  await page.goto('/home-v2/schools/healing?period=month&date=2026-12-13');
  const footer = page.locator('#application-sidebar .v2-sidebar-footer');

  await footer.getByRole('button', { name: /Switch role, currently Owner/ }).click();
  await footer.getByRole('option', { name: /School facilitator/ }).click();
  await page.getByRole('link', { name: 'Kwesi Boateng' }).click();
  await page.getByRole('combobox', { name: 'Progress status' }).click();
  await page.getByRole('option', { name: 'Completed' }).click();
  await footer.getByRole('button', { name: /Switch role, currently School facilitator/ }).click();
  await footer.getByRole('option', { name: /^Owner$/ }).click();
  await page
    .locator('#application-sidebar')
    .getByRole('link', { name: 'Healing & Deliverance' })
    .click();
  await page.getByRole('link', { name: 'Cohort 2026-Q4' }).click();
  await expect(page.getByText('5 enrolled · 4 active · 1 completed')).toBeVisible();
  await expect(page.getByText('13', { exact: true })).toBeVisible();
  await expect(page.getByText('Kwesi Boateng')).toHaveCount(0);
});

test('shows the marriage cohort breakdown and period empty state', async ({ page }) => {
  await page.goto('/home-v2/schools/marriage-counseling?period=month&date=2026-12-13');
  await page.getByRole('link', { name: 'Couples 2026-Q3' }).click();
  await expect(page.getByText('2 enrolled · 0 active · 2 completed')).toBeVisible();
  await expect(page.getByText('16', { exact: true })).toBeVisible();
  await expect(page.getByText('Family foundations')).toBeVisible();
  await expect(page.getByText('Isaac Osei')).toHaveCount(0);
  await page.goto(
    '/home-v2/schools/marriage-counseling?period=month&date=2025-01-01&cohort=Couples+2026-Q3'
  );
  await expect(page.getByRole('heading', { name: 'No enrollments in this cohort' })).toBeVisible();
});

test('opens service collections and previews a tithe workbook without exposing contributor names', async ({
  page
}) => {
  await page.goto('/home-v2/finance/welfare?period=month&date=2026-12-13');
  await page.locator('main details summary').first().click();
  await expect(page.locator('main details[open]')).toContainText('Entry 1');
  await page.goto('/home-v2/finance/tithe?period=month&date=2026-12-13');
  const workbook = writeXlsxFile([
    ['Contributor', 'Date', 'GHS'],
    ['Private contributor', '2026-12-01', '12.05'],
    ['Another contributor', '2026-12-02', '10.50']
  ]);

  await page.locator('#tithe-file').setInputFiles({
    name: 'ledger.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: await workbook.toBuffer()
  });
  await page.getByRole('combobox', { name: 'Date column' }).click();
  await page.getByRole('option', { name: 'Column B' }).click();
  await page.getByRole('combobox', { name: 'Amount column (GHS)' }).click();
  await page.getByRole('option', { name: 'Column C' }).click();
  await page.getByRole('button', { name: 'Preview totals' }).click();
  await expect(page.locator('main .total')).toContainText('22.55');
  await page.locator('main details summary').click();
  await expect(page.locator('main details[open]')).toContainText('12.05');
  await expect(page.locator('main')).not.toContainText('Private contributor');
  await page.getByRole('button', { name: 'Clear preview' }).click();
  await expect(page.locator('main')).not.toContainText('22.55');
});

test('keeps guides and weekly bulletin drill-downs inside the owner workspace', async ({
  page
}) => {
  await page.goto('/home-v2/resources');
  await page.getByRole('link', { name: 'Read Word Digest attendance' }).click();
  await expect(page.getByRole('heading', { name: 'Word Digest attendance' })).toBeVisible();
  await page.getByRole('link', { name: 'Open Sunday report' }).click();
  await expect(page).toHaveURL(/\/home-v2\/reports\/sunday$/);
  await page.goto('/home-v2/announcements?date=2026-12-13');
  await page.getByRole('link', { name: 'Previous week' }).click();
  await page.getByRole('link', { name: 'View Wednesday report' }).click();
  await expect(page).toHaveURL(/\/reports\/mid-week\?period=week&date=2026-11-30$/);
  await expect(
    page.getByRole('heading', { name: 'Attendance by location and group' })
  ).toBeVisible();
  await expect(page.getByText('First Timers class', { exact: true })).toHaveCount(0);
});
