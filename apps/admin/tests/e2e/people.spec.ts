import { expect, test } from '@playwright/test';
import writeXlsxFile from 'write-excel-file/node';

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

test('imports approved workbook rows without collecting dates of birth', async ({ page }) => {
  const workbook = writeXlsxFile([
    ['Full name', 'Person type', 'Phone number', 'Neighbourhood'],
    ['Nana Badu', 'Person', '024 555 0142', 'Osu'],
    ['Ama Owusu', 'Visitor', '024 555 0142', 'Adabraka'],
    ['Kweku Lamptey', 'Person', '024 555 0142', 'Madina']
  ]);
  const buffer = await workbook.toBuffer();

  await page.goto('/people/import');
  await page.getByLabel('2. Upload completed workbook').setInputFiles({
    name: 'people-v2.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer
  });

  await expect(page.getByRole('heading', { name: 'Review workbook rows' })).toBeVisible();
  await expect(page.getByText('2 ready · 1 need review · 0 excluded')).toBeVisible();
  await page.getByLabel('Create separately').check();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm import' })).toBeVisible();
  await page.getByRole('button', { name: 'Create people' }).click();

  await expect(page.getByText('Import complete')).toBeVisible();
  await expect(
    page.getByText(
      'Created 3 people. Excluded 0 rows were not added. Deferred 0 rows need later review.'
    )
  ).toBeVisible();
});

test('lets a possible duplicate be deferred without creating or merging it', async ({ page }) => {
  const workbook = writeXlsxFile([
    ['Full name', 'Person type', 'Phone number', 'Neighbourhood'],
    ['Ama Owusu', 'Visitor', '024 555 0142', 'Adabraka']
  ]);
  const buffer = await workbook.toBuffer();

  await page.goto('/people/import');
  await page.getByLabel('2. Upload completed workbook').setInputFiles({
    name: 'possible-duplicate.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer
  });

  await expect(page.getByText('Compare with Ama Owusu')).toBeVisible();
  await page.getByLabel('Defer for later review').check();
  await page.getByRole('button', { name: 'Confirm import' }).click();
  await page.getByRole('button', { name: 'Create people' }).click();

  await expect(
    page.getByText(
      'Created 0 people. Excluded 0 rows were not added. Deferred 1 row needs later review.'
    )
  ).toBeVisible();
});

test('ships a standalone offline document without app bundles', async ({ request }) => {
  const response = await request.get('/offline.html');
  const document = await response.text();

  expect(response.ok()).toBe(true);
  expect(document).toContain('This pilot needs a connection');
  expect(document).not.toContain('<script');
  expect(document).not.toContain('/_app/');
});

test('adds a person without collecting their date of birth', async ({ page }) => {
  await page.goto('/people/add');

  await page.getByLabel('Full name').fill('Esi Addo');
  await page.getByLabel('Phone number').fill('+233 24 555 0167');
  await page.getByLabel('Neighbourhood').fill('Osu');
  await page.getByRole('button', { name: 'Save person' }).click();

  const notification = page.locator('[data-sonner-toast]').filter({
    hasText: 'Person saved.'
  });

  await expect(notification).toBeVisible();
  await expect(notification).toHaveAttribute('aria-live', 'polite');

  const closeButton = notification.getByRole('button', {
    name: 'Dismiss notification'
  });
  const [toastBox, closeButtonBox] = await Promise.all([
    notification.boundingBox(),
    closeButton.boundingBox()
  ]);

  expect(toastBox).not.toBeNull();
  expect(closeButtonBox).not.toBeNull();

  if (toastBox && closeButtonBox) {
    expect(closeButtonBox.x).toBeGreaterThanOrEqual(toastBox.x);
    expect(closeButtonBox.y).toBeGreaterThanOrEqual(toastBox.y);
    expect(closeButtonBox.x + closeButtonBox.width).toBeLessThanOrEqual(
      toastBox.x + toastBox.width
    );
    expect(closeButtonBox.y + closeButtonBox.height).toBeLessThanOrEqual(
      toastBox.y + toastBox.height
    );
  }

  await closeButton.click();
  await expect(notification).not.toBeVisible();
  await page.getByLabel('Search people').fill('Esi Addo');
  await expect(page.getByRole('link', { name: 'Esi Addo' })).toBeVisible();
  await expect(page.getByLabel('Date of birth')).toHaveCount(0);
});

test('adds a visitor without inferring their neighbourhood or membership', async ({ page }) => {
  await page.goto('/people/add');

  await page.getByRole('combobox', { name: 'Person type' }).click();
  await page.getByRole('option', { name: 'Visitor', exact: true }).click();
  await page.getByLabel('Full name').fill('Mira Daniels');
  await page.getByLabel('Phone number').fill('024 555 0198');
  await page.getByRole('button', { name: 'Save person' }).click();

  await expect(page).toHaveURL(/\/people$/);
  await page.getByLabel('Search people').fill('Mira Daniels');
  await expect(page.getByText('Visitor', { exact: true })).toBeVisible();
  await expect(page.getByText('Not provided', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Not a member', { exact: true })).toBeVisible();
});

test('automatically dismisses shared success notifications after a short delay', async ({
  page
}) => {
  await page.goto('/people/add');

  await page.getByLabel('Full name').fill('Akosua Mensah');
  await page.getByLabel('Phone number').fill('+233 24 555 0168');
  await page.getByLabel('Neighbourhood').fill('Labone');
  await page.getByRole('button', { name: 'Save person' }).click();

  const notification = page.locator('[data-sonner-toast]').filter({
    hasText: 'Person saved.'
  });

  await expect(notification).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(notification).not.toBeVisible({ timeout: 5500 });
});

test('uses ancestor-only breadcrumbs and preserves the unsaved-entry guard', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people/add');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  const parent = breadcrumb.getByRole('link', { name: 'People & Membership', exact: true });

  await expect(parent).toHaveAttribute('href', '/people');
  await expect(parent).toHaveCSS('text-decoration-line', 'none');
  await expect(breadcrumb.getByText('Add a person', { exact: true })).toHaveCount(0);

  await page.getByLabel('Full name').fill('Unsaved Person');
  await parent.click();
  await expect(page.getByRole('heading', { name: 'Leave unsaved entry?' })).toBeVisible();

  await page.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByLabel('Full name')).toHaveValue('Unsaved Person');

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.mouse.move(0, 0);
  await expect(parent).toHaveCSS('text-decoration-line', 'none');
  await parent.hover();
  await expect(parent).toHaveCSS('text-decoration-line', 'underline');
  await expect(parent).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('requires an explicit possible-duplicate import decision', async ({ page }) => {
  const workbook = writeXlsxFile([
    ['Full name', 'Person type', 'Phone number', 'Neighbourhood'],
    [' '],
    ['Ama Owusu', 'Visitor', '024 555 0142', 'Adabraka'],
    ['Ama Owusu', 'Visitor', '024 555 0142', 'Adabraka']
  ]);
  const buffer = await workbook.toBuffer();

  await page.goto('/people/import');
  await page.getByLabel('2. Upload completed workbook').setInputFiles({
    name: 'duplicate-people.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer
  });

  const confirm = page.getByRole('button', { name: 'Confirm import' });

  await expect(confirm).toBeDisabled();
  await expect(page.locator('.import-table td[data-label="Row"]')).toHaveText(['3', '4']);

  await page.getByLabel('Exclude row').first().check();
  await page.getByLabel('Create separately').last().check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('heading', { name: 'Confirm import' })).toBeVisible();
  await page.getByRole('button', { name: 'Create people' }).click();

  await expect(page.getByText('Created 1 person. Excluded 1 row was not added.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm import' })).toHaveCount(0);
});

test('asks before leaving a dirty entry', async ({ page }) => {
  await page.goto('/people/add');

  await page.getByLabel('Full name').fill('Unsaved Person');
  await page.getByRole('link', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'Leave unsaved entry?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();

  await expect(page.getByLabel('Full name')).toHaveValue('Unsaved Person');
});

test('keeps the session when a dirty-entry logout is cancelled, then signs out after confirmation', async ({
  page
}) => {
  await page.goto('/people/add');
  await page.getByLabel('Full name').fill('Unsaved Person');

  await page.locator('.v2-sidebar-footer').getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Leave unsaved entry?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();

  await expect(page).toHaveURL(/\/people\/add$/);
  await expect(page.locator('#application-sidebar')).toContainText('Ama Owusu');
  await expect(page.getByLabel('Full name')).toHaveValue('Unsaved Person');

  await page.locator('.v2-sidebar-footer').getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('button', { name: 'Discard entry' }).click();

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});

test('registers a PWA worker and redirects an offline navigation to the standalone explanation', async ({
  page,
  context
}) => {
  await page.goto('/people');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);

  const cachedUrls = await page.evaluate(async () => {
    const cacheNames = await caches.keys();
    const cache = await caches.open(
      cacheNames.find((name) => name.startsWith('eglise-shell-')) ?? ''
    );
    const requests = await cache.keys();

    return requests.map((request) => new URL(request.url).pathname);
  });

  expect(cachedUrls).toContain('/offline.html');
  expect(cachedUrls).not.toContainEqual(expect.stringMatching(/^\/_app\//));

  await context.setOffline(true);
  await page.goto('/people');

  await expect(page).toHaveURL(/offline\.html$/);
  await expect(page.getByRole('heading', { name: 'This pilot needs a connection' })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/offline\.html$/);
  await expect(page.getByRole('heading', { name: 'This pilot needs a connection' })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(page.getByRole('heading')).toHaveText(['Desktop required']);
  await page.setViewportSize({ width: 961, height: 844 });
  await expect(page.getByRole('heading', { name: 'This pilot needs a connection' })).toBeVisible();
  await context.setOffline(false);
});

test('keeps uploaded-record review and duplicate controls within desktop widths', async ({
  page
}) => {
  const workbook = writeXlsxFile([
    ['Full name', 'Person type', 'Phone number', 'Neighbourhood'],
    [
      'Ama Owusu',
      'Visitor',
      '024 555 0142',
      'A very long neighbourhood name for responsive review'
    ],
    ['Visitor missing phone', 'Visitor', '', 'Osu']
  ]);
  const buffer = await workbook.toBuffer();

  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto('/people/import');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await page.getByLabel('2. Upload completed workbook').setInputFiles({
    name: 'review.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer
  });
  await expect(page.getByRole('heading', { name: 'Review workbook rows' })).toBeVisible();
  await expect(page.getByText('Phone number needs correction.')).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Confirm import' });
  const help = page.locator('#confirm-import-help');

  await expect(confirm).toBeDisabled();
  await expect(help).toHaveText(/Decide how to handle 1 matching\s+name/);
  await confirm.scrollIntoViewIfNeeded();
  await expect(help).toBeInViewport();
  await page.getByLabel('Create separately').check();
  for (const width of [961, 1280, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await expect(page.getByLabel('Create separately')).toBeChecked();
    const bounds = await page.getByLabel('2. Upload completed workbook').boundingBox();

    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    const lastStep = await page.locator('.import-steps li').last().boundingBox();

    expect(lastStep!.x + lastStep!.width).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
});
