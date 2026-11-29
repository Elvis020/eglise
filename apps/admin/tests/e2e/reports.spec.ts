import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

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

test('adds a visitor, checks them in and carries the calendar filter into a PDF report', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/attendance/sample-sunday-service');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  const attendeePagination = page.locator('.attendance-person-results + .directory-pagination');

  await expect(attendeePagination).toBeVisible();
  await page.getByRole('searchbox', { name: 'Find a person' }).fill('No matching person');
  await expect(attendeePagination).toHaveCount(0);
  await page.getByRole('searchbox', { name: 'Find a person' }).fill('');
  await expect(attendeePagination).toBeVisible();
  await page.getByRole('button', { name: 'Add person and check in' }).click();
  await page.getByLabel('Full name').fill('Mobile Visitor');
  await page.getByRole('button', { name: 'Save and check in' }).click();
  await expect(page.locator('#phone-error')).not.toBeEmpty();
  await page.getByLabel('Phone number').fill('024 555 0199');
  await page.getByRole('button', { name: 'Save and check in' }).click();
  await expect(page.getByRole('button', { name: 'Undo check-in', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Attendance', exact: true }).click();
  await page.getByLabel('Date within period', { exact: true }).fill('05/10/2026');
  await page.getByLabel('Date within period', { exact: true }).press('Tab');
  await page.getByRole('link', { name: /Total attendance/ }).click();
  await expect(page).toHaveURL(/reports\?period=month&date=2026-10-05/);
  await page.getByRole('link', { name: /View report for Sunday service/ }).click();
  await expect(page).toHaveURL(/reports\/sample-sunday-service\?period=month&date=2026-10-05/);
  await expect(page.getByText('Mobile Visitor', { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/reports\?period=month&date=2026-10-05/);
  const downloadPromise = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Download PDF' }).click();
  const download = await downloadPromise;

  await download.saveAs('test-results/attendance-report.pdf');
  const file = await download.path();
  const bytes = await readFile(file!);

  expect(bytes.subarray(0, 8).toString()).toBe('%PDF-1.4');
  expect(download.suggestedFilename()).toBe('attendance-2026-10-01-2026-10-31.pdf');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true
  );
  await page.screenshot({ path: 'test-results/attendance-mobile.png', fullPage: true });
});

test('keeps quick navigation on forms and uses browser history', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/people');
  const quick = page.getByRole('navigation', { name: 'Mobile quick navigation' });

  await quick.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/people$/);
  await quick.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(quick).toBeHidden();
  await page.getByRole('button', { name: 'Close application navigation' }).click();
  await expect(quick).toBeVisible();
  await page.getByRole('link', { name: 'Add person', exact: true }).click();
  await expect(quick).toBeVisible();
});

test('returns to the current calendar period with a text action after Next', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00Z'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/reports?period=year&date=2026-11-28&page=2');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const calendar = page.locator('.calendar-filter');
  const next = calendar.getByRole('button', { name: 'Next period' });
  const currentYear = calendar.getByRole('button', { name: 'This year', exact: true });

  await expect(currentYear).toBeHidden();
  const initialNextPosition = (await next.boundingBox())!.x;

  await next.click();
  await expect(page).toHaveURL(/period=year&date=2027-01-01$/);
  await expect(currentYear).toBeVisible();
  await expect(currentYear).toHaveCSS('border-top-width', '0px');
  const currentNextPosition = (await next.boundingBox())!.x;

  expect(currentNextPosition).toBeCloseTo(initialNextPosition, 0);
  expect((await currentYear.boundingBox())!.x).toBeGreaterThan(currentNextPosition);
  await expect(currentYear).toHaveCSS('text-decoration-line', 'none');
  const restColor = await currentYear.evaluate((button) => getComputedStyle(button).color);

  await currentYear.hover();
  await expect(currentYear).toHaveCSS('text-decoration-line', 'underline');
  await expect(currentYear).not.toHaveCSS('color', restColor);
  await currentYear.click();
  await expect(page).toHaveURL(/period=year&date=2026-11-28$/);
  await expect(currentYear).toBeHidden();
  await expect(next).toBeFocused();

  await page.setViewportSize({ width: 320, height: 730 });
  await page.goto('/reports?period=week&date=2026-11-24#report-events');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const today = calendar.getByRole('button', { name: 'Today', exact: true });

  await expect(today).toBeVisible();
  expect((await today.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await today.click();
  await expect(page).toHaveURL(/period=week&date=2026-11-28#report-events$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('offers an in-app create event action when the open register is empty', async ({ page }) => {
  await page.goto('/attendance?period=month&date=2021-01-01');

  const openEvents = page.getByRole('region', { name: 'Open events' });
  const create = openEvents.getByRole('link', { name: 'Create an event', exact: true });

  await expect(openEvents.getByText(/No open events/)).toBeVisible();
  await expect(create).toHaveClass(/button/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(create).toBeVisible();
  expect((await create.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await create.click();
  await expect(page).toHaveURL(/\/attendance\/new/);
});

test('paginates completed attendance events and keeps the table row a native event link', async ({
  page
}) => {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00Z'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/attendance?period=year&date=2026-11-28');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const frame = page.locator('.records-table-frame', {
    has: page.locator('.attendance-events-table')
  });
  const table = frame.locator('table');
  const pagination = page.locator('.directory-pagination');
  const pageIndicator = pagination.locator('[aria-current="page"]');

  await expect(table.getByRole('row')).toHaveCount(9);
  await expect(pageIndicator).toHaveText(/Page 1 of [2-9]/);

  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(pageIndicator).toHaveText(/Page 2 of [2-9]/);
  await expect(table.getByRole('row')).toHaveCount(9);

  await page.getByRole('button', { name: 'Previous period' }).click();
  await expect(page).toHaveURL(/date=2025/);
  await page.getByRole('button', { name: 'Next period' }).click();
  await expect(pageIndicator).toHaveText(/Page 1 of [2-9]/);
  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(pageIndicator).toHaveText(/Page 2 of [2-9]/);

  let eventLink = table.getByRole('link').first();
  let eventHref = await eventLink.getAttribute('href');

  const rowTarget = table.locator('tbody tr').first().locator('td').first();

  await rowTarget.scrollIntoViewIfNeeded();
  const targetBox = await rowTarget.boundingBox();

  if (!targetBox) throw new Error('Completed-event row target was not visible.');

  await page.mouse.click(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);
  await expect(page).toHaveURL(new RegExp(`${eventHref}$`));

  await page.goBack();
  await expect(table).toBeVisible();

  eventLink = table.getByRole('link').first();
  eventHref = await eventLink.getAttribute('href');

  await eventLink.focus();
  await expect(eventLink).toBeFocused();

  await eventLink.press('Enter');
  await expect(page).toHaveURL(new RegExp(`${eventHref}$`));
});

test('keeps mobile navigation and the same document during workspace navigation', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/people');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let documentRequests = 0;

  page.on('request', (request) => {
    if (request.resourceType() === 'document') documentRequests += 1;
  });

  await page.route('**/settings/__data.json*', async (route) => {
    await gate;
    await route.continue();
  });
  const quick = page.getByRole('navigation', { name: 'Mobile quick navigation' });
  const navigation = quick.getByRole('link', { name: 'Settings' }).click();

  try {
    await expect(page.locator('.route-skeleton-navigation')).toBeInViewport();
    await expect(page.getByRole('heading', { name: 'People directory' })).toBeHidden();
    await expect(quick).toBeInViewport();
  } finally {
    release();
  }
  await navigation;
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator('.route-skeleton-navigation')).toHaveCount(0);
  await expect(quick.getByRole('link', { name: 'Settings' })).toHaveCSS(
    'text-decoration-line',
    'none'
  );
  await quick.getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/\/people$/);
  await page.getByRole('link', { name: 'Open Ama Owusu' }).click();
  await expect(page).toHaveURL(/\/people\/ama-owusu$/);
  await quick.getByRole('button', { name: 'Menu' }).click();
  await page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('link', { name: 'Reports', exact: true })
    .click();
  await expect(page).toHaveURL(/\/reports$/);
  expect(documentRequests).toBe(0);
});

test('animates committed route changes and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;

    Element.prototype.animate = function (keyframes, options) {
      if (
        this.id === 'main-content' &&
        typeof options === 'object' &&
        options?.id === 'route-enter'
      ) {
        const history = document.documentElement.dataset.routeEntries ?? '';

        document.documentElement.dataset.routeEntries = history + window.location.pathname + '|';
      }

      return animate.call(this, keyframes, options);
    };
  });
  await page.goto('/people');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const html = page.locator('html');
  const sidebar = page.locator('.sidebar');

  await expect(html).not.toHaveAttribute('data-route-entries', /.+/);
  await sidebar.getByRole('link', { name: 'Church settings' }).click();
  await expect(html).toHaveAttribute('data-route-entries', '/settings|');
  await page.goBack();
  await expect(html).toHaveAttribute('data-route-entries', '/settings|/people|');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sidebar.getByRole('link', { name: 'Reports', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Attendance reporting' })).toBeVisible();
  await expect(html).toHaveAttribute('data-route-entries', '/settings|/people|');
});

test('paginates report events, preserves the report page, and keeps the PDF period-wide', async ({
  page
}) => {
  await page.clock.setFixedTime(new Date('2026-11-28T12:00:00Z'));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/reports?period=year&date=2026-11-28&page=1.5');

  const frame = page.locator('.records-table-frame', {
    has: page.locator('.reports-events-table')
  });
  const table = frame.locator('table');
  const pagination = frame.locator('.directory-pagination');
  const signedInAdministrator = page.locator('.sidebar').getByText('Ama Owusu', { exact: true });
  const fullPeriodSummary = page.locator('.summary-grid');

  await expect(signedInAdministrator).toHaveCount(1);
  await expect(fullPeriodSummary).toHaveCount(1);
  await expect(table.getByRole('row')).toHaveCount(9);
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(/Page 1 of [2-9]/);

  const fullPeriodTotals = await fullPeriodSummary.innerText();
  const pdfButton = page.getByRole('button', { name: 'Download PDF' });
  const firstDownloadPromise = page.waitForEvent('download');

  await pdfButton.click();
  const firstDownload = await firstDownloadPromise;
  const firstPdf = await readFile((await firstDownload.path())!);

  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(/Page 2 of [2-9]/);
  await expect(fullPeriodSummary).toHaveText(fullPeriodTotals, { useInnerText: true });

  const downloadPromise = page.waitForEvent('download');

  await pdfButton.click();

  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe('attendance-2026-01-01-2026-12-31.pdf');
  expect(firstPdf.equals(await readFile((await download.path())!))).toBe(true);

  const eventLink = table.getByRole('link').first();

  await eventLink.click();
  await expect(page).toHaveURL(/\/reports\/[^?]+\?period=year&date=2026-11-28&page=2/);
  await expect(page.getByRole('heading', { name: 'Individual attendees' })).toBeVisible();

  const attendeeSection = page.getByRole('region', { name: 'Individual attendees' });
  const attendeeTable = attendeeSection.getByRole('table');
  const attendeePagination = attendeeSection.locator('.directory-pagination');

  await expect(attendeeTable.getByRole('columnheader')).toHaveText([
    'Person',
    'Type',
    'Neighbourhood'
  ]);
  await expect(attendeeTable.locator('tbody tr')).toHaveCount(12);
  const firstAttendee = await attendeeTable.locator('tbody tr').first().innerText();

  await expect(attendeePagination.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await attendeePagination.getByRole('button', { name: 'Next' }).click();
  await expect(attendeePagination.locator('[aria-current="page"]')).toHaveText(/Page 2 of /);
  await expect(attendeeTable.locator('tbody tr').first()).not.toHaveText(firstAttendee);
  await expect(page).toHaveURL(/period=year&date=2026-11-28&page=2$/);
  const eventDownloadPromise = page.waitForEvent('download');

  await page.getByRole('button', { name: 'Download PDF' }).click();
  const eventDownload = await eventDownloadPromise;

  expect(eventDownload.suggestedFilename()).toMatch(/^attendance-\d{4}-\d{2}-\d{2}-.+\.pdf$/);
  expect((await readFile((await eventDownload.path())!)).subarray(0, 8).toString()).toBe(
    '%PDF-1.4'
  );
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(
    true
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(attendeePagination).toBeVisible();
  await expect(attendeeTable.locator('tbody tr')).toHaveCount(5);
  const mobileRow = attendeeTable.locator('tbody tr').first();

  expect((await mobileRow.locator('th').boundingBox())!.width).toBeCloseTo(
    (await mobileRow.boundingBox())!.width,
    0
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });

  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Reports' })
    .click();
  await expect(page).toHaveURL(/\/reports\?period=year&date=2026-11-28&page=2/);
  await expect(pagination.locator('[aria-current="page"]')).toHaveText(/Page 2 of [2-9]/);

  await page.getByRole('button', { name: 'Previous period' }).click();
  await expect(page).toHaveURL(/date=2025/);
  await expect(page).not.toHaveURL(/page=/);
  await expect(pagination.locator('[aria-current="page"]')).not.toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/reports\?period=year&date=2026-11-28&page=2/);

  const footer = frame.locator('.records-table-pagination');

  await pagination.getByRole('button', { name: 'Next' }).click();
  await expect(pagination.getByText('Showing 17–19 of 19 records')).toBeVisible();

  const frameBounds = (await frame.boundingBox())!;
  const bodyBounds = (await frame.locator('.records-table-scroll').boundingBox())!;
  const footerBounds = (await footer.boundingBox())!;
  const lastRowBounds = (await frame.locator('tbody tr').last().boundingBox())!;

  expect(lastRowBounds.y + lastRowBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(bodyBounds.y + bodyBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(footerBounds.y + footerBounds.height).toBeCloseTo(
    frameBounds.y + frameBounds.height - 1,
    0
  );
  await page.goBack();
  await expect(page).toHaveURL(/\/reports\?period=year&date=2026-11-28&page=2/);

  await page.setViewportSize({ width: 320, height: 568 });

  const previous = pagination.getByRole('button', { name: 'Previous' });
  const next = pagination.getByRole('button', { name: 'Next' });

  await expect(pagination.getByText('Showing 9–16 of 19 records')).toBeVisible();
  expect((await pagination.boundingBox())!.width).toBeCloseTo((await frame.boundingBox())!.width);

  for (const button of [previous, next]) {
    const bounds = (await button.boundingBox())!;

    expect(bounds.width).toBeGreaterThanOrEqual(44);
    expect(bounds.height).toBeGreaterThanOrEqual(44);
  }

  await previous.click();
  await expect(pagination.getByText('Showing 1–8 of 19 records')).toBeVisible();
  await expect(previous).toBeDisabled();
});

test('shows a recoverable fallback for an unavailable report event', async ({ page }) => {
  await page.goto('/reports/no-longer-available?period=month&date=2026-10-05');

  await expect(page.getByRole('heading', { name: 'Report unavailable' })).toBeVisible();
  await page.getByRole('link', { name: 'Return to reports' }).click();
  await expect(page).toHaveURL(/\/reports\?period=month&date=2026-10-05/);
});

test.describe('desktop with classic scrollbars', () => {
  test('keeps desktop layout stable when vertical overflow appears and is removed', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 2400 });
    await page.goto('/settings');
    // Exercise a scrollbar that takes up layout space on hosts that default to overlay scrollbars.
    await page.addStyleTag({ content: '::-webkit-scrollbar { width: 19px; }' });

    const signedInAdministrator = page.locator('.sidebar').getByText('Ama Owusu', { exact: true });
    const mainContent = page.locator('#main-content');

    await expect(signedInAdministrator).toHaveCount(1);
    await expect(mainContent).toHaveCount(1);
    await expect(mainContent).toBeVisible();
    await expect(page.locator('body')).toHaveCSS('overflow-y', 'auto');
    await expect(page.locator('html')).toHaveCSS('scrollbar-gutter', 'stable');

    const result = await page.evaluate(() => {
      const main = document.getElementById('main-content');

      if (!main) throw new Error('Expected the application main content element.');

      const geometry = () => {
        const rect = main.getBoundingClientRect();

        return { left: rect.left, right: rect.right, width: rect.width };
      };
      const root = document.documentElement;
      const initiallyFits = root.scrollHeight <= root.clientHeight;
      const initial = geometry();
      const spacer = document.createElement('div');

      spacer.id = 'scrollbar-stability-spacer';
      spacer.style.height = '200vh';
      document.body.append(spacer);

      const overflowsWithSpacer = root.scrollHeight > root.clientHeight;
      const withOverflow = geometry();

      spacer.remove();

      const fitsAfterRemoval = root.scrollHeight <= root.clientHeight;
      const afterRemoval = geometry();

      return {
        afterRemoval,
        fitsAfterRemoval,
        initial,
        initiallyFits,
        overflowsWithSpacer,
        withOverflow
      };
    });

    expect(result.initiallyFits).toBe(true);
    expect(result.overflowsWithSpacer).toBe(true);
    expect(result.fitsAfterRemoval).toBe(true);
    expect(result.withOverflow).toEqual(result.initial);
    expect(result.afterRemoval).toEqual(result.initial);
  });
});

test('keeps mobile check-in results within easy reach and available for immediate correction', async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/attendance/sample-sunday-service');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  const search = page.getByRole('searchbox', { name: 'Find a person' });
  const filterToggle = page.getByRole('button', { name: 'Filter by first letter', exact: true });
  const initials = page.getByRole('group', { name: 'Filter people by first letter' });

  await expect(initials).toBeHidden();
  await filterToggle.click();
  await expect(initials).toBeVisible();
  await filterToggle.click();
  await expect(initials).toBeHidden();

  await search.fill('No matching person');
  const clear = page.getByRole('button', { name: 'Clear search', exact: true });

  expect((await clear.boundingBox())!.width).toBeGreaterThanOrEqual(44);
  await clear.click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');

  await search.fill('Owusu');
  const result = page.locator('.attendance-person-result').filter({ hasText: 'Ama Owusu' });

  await expect(result).toBeVisible();
  if (await result.getByRole('button', { name: 'Undo check-in', exact: true }).isVisible()) {
    await result.getByRole('button', { name: 'Undo check-in', exact: true }).click();
  }

  const checkIn = result.getByRole('button', { name: 'Check in', exact: true });

  expect((await checkIn.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await checkIn.click();
  await expect(search).toHaveValue('Owusu');
  await result.getByRole('button', { name: 'Undo check-in', exact: true }).click();
  await expect(checkIn).toBeFocused();
});
