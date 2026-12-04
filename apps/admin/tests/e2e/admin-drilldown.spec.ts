import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-13T14:00:00Z'));
  await page.addInitScript(() => {
    localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'admin@eglise.test', name: 'Pilot admin' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
    sessionStorage.setItem('eglise-v2-active-role', 'admin');
  });
});

test('reviews welfare collections and returns from a guide through an attendee profile', async ({
  page
}) => {
  await page.goto('/home-v2/finance/welfare?period=month&date=2026-12-13');
  await page.locator('main details summary').first().click();
  await expect(page.locator('main details[open]')).toContainText('Entry 1');

  const sidebar = page.locator('#application-sidebar');

  await sidebar.getByRole('link', { name: 'Attendance' }).click();
  await page.getByRole('link', { name: 'Record attendance' }).click();
  await page.getByLabel('Attendance count').fill('1');
  await page.getByLabel('Service or event name').fill('Synthetic Sunday service');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('searchbox', { name: 'Search recorded members' }).fill('Ama Owusu');
  await page.getByRole('button', { name: /Ama Owusu/ }).click();
  await expect(page.getByRole('list', { name: 'Selected attendees' })).toContainText('Ama Owusu');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Save attendance' }).click();

  await sidebar.getByRole('link', { name: 'Resources' }).click();
  await page.getByRole('link', { name: 'Read Word Digest attendance' }).click();
  await page.getByRole('link', { name: 'Open Sunday attendance' }).click();
  await expect(page).toHaveURL(/serviceDay=sunday/);
  await page.getByRole('button', { name: 'Synthetic Sunday service', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Ama Owusu' }).click();
  await expect(page.getByRole('heading', { name: 'Ama Owusu' })).toBeVisible();
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Close attendance details' }).click();
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/home-v2\/resources\?guide=word-digest$/);
});

test('opens a weekly programme in scoped attendance and returns to the same week', async ({
  page
}) => {
  await page.goto('/home-v2/announcements?period=week&date=2026-12-13');
  await page.getByRole('link', { name: 'View Wednesday attendance' }).click();
  await expect(page).toHaveURL(/serviceDay=mid-week/);
  await expect(page.getByRole('heading', { name: 'Attendance', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
  await expect(page).toHaveURL(/\/home-v2\/announcements\?period=week&date=2026-12-13$/);
});
