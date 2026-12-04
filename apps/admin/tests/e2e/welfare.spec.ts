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
  test(`records contributions and recurring payments at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/welfare?category=contributions');
    await page.getByRole('link', { name: 'Add contribution', exact: true }).click();
    await page.getByLabel('Find a person').fill('Ama');
    await page.getByRole('button', { name: /Ama Owusu/ }).click();
    await page.getByLabel('Contribution description').fill('October welfare collection');
    await page.getByLabel('Amount (GHS)').fill('125.50');
    await page.getByRole('button', { name: 'Save contribution' }).click();
    await expect(page.getByRole('row', { name: /Ama Owusu/ })).toContainText('125.50');
    await expect(page.getByRole('row', { name: /Ama Owusu/ })).toContainText('Received');
    await page.getByRole('link', { name: 'Recurring support', exact: true }).click();
    await page.getByRole('link', { name: 'Add recurring support', exact: true }).click();
    await page.getByLabel('Find a person').fill('Ama');
    await page.getByRole('button', { name: /Ama Owusu/ }).click();
    await page.getByLabel('Support name').fill('Monthly support');
    await page.getByLabel('Amount (GHS) per payment').fill('100');
    await page.getByLabel('First payment due', { exact: true }).fill('01/01/2026');
    await page.getByLabel('First payment due', { exact: true }).press('Tab');
    await page.getByLabel('Schedule end date', { exact: true }).fill('01/12/2026');
    await page.getByLabel('Schedule end date', { exact: true }).press('Tab');
    await page.getByRole('button', { name: 'Save welfare', exact: true }).click();
    await expect(
      page.locator('.welfare-totals').getByText('Outstanding', { exact: true })
    ).toBeVisible();
    const firstPayment = page
      .getByRole('row', { name: /Monthly support.*2026-01-01/ })
      .getByRole('button', { name: /^Mark as paid:/ });

    await firstPayment.click();
    const paymentDialog = page.getByRole('dialog', { name: 'Record support payment' });

    await expect(paymentDialog).toBeVisible();
    await expect(paymentDialog).toContainText('Monthly support');
    await expect(paymentDialog.getByLabel('Payment date')).toHaveValue(/\d{2}\/\d{2}\/\d{4}/);
    await page.keyboard.press('Escape');
    await expect(paymentDialog).not.toBeVisible();
    await firstPayment.click();
    await expect(paymentDialog).toBeVisible();
    await paymentDialog.getByRole('button', { name: 'Record payment' }).click();
    await expect(firstPayment).toHaveCount(0);
    await expect(page.getByRole('row', { name: /Ama Owusu.*2026-01-01/ })).toContainText('Paid');
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    await page.screenshot({ path: `test-results/welfare-${width}.png`, fullPage: true });
  });
}

test('guards calendar-only edits and preserves the form when cancelled', async ({ page }) => {
  await page.goto('/welfare/new');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Open calendar' }).first().click();
  await page.locator('.eglise-date-picker-grid button:not([disabled])').first().click();
  await page.getByRole('link', { name: 'Cancel', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Leave without saving?' });

  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page).toHaveURL(/\/welfare\/new$/);
});

test('adds a contributor inline and records emergency assistance', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/welfare/new?category=contributions');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  await page.getByLabel('Full name').fill('Ama Owusu');
  await page.getByLabel('Phone number').fill('024 555 0188');
  await page.getByRole('button', { name: 'Save person', exact: true }).click();
  await expect(page.getByText('Possible existing person: Ama Owusu')).toBeVisible();
  await page.getByLabel('Full name').fill('New Contributor');
  await page.getByRole('button', { name: 'Save person', exact: true }).click();
  await expect(page.getByText('New Contributor', { exact: true })).toBeVisible();
  await page.getByLabel('Contribution description').fill('Welfare fund');
  await page.getByLabel('Amount (GHS)', { exact: true }).fill('50');
  await page.getByRole('button', { name: 'Save contribution' }).click();
  await expect(page.getByRole('row', { name: /New Contributor/ })).toContainText('50.00');
  await page.getByRole('link', { name: 'Recurring support', exact: true }).click();
  await page.getByRole('link', { name: 'Add recurring support', exact: true }).click();
  await page.getByRole('combobox', { name: 'Support type' }).click();
  await page.getByRole('option', { name: 'Emergency assistance', exact: true }).click();
  await page.getByLabel('Find a person').fill('New Contributor');
  await page.getByRole('button', { name: /New Contributor/ }).click();
  await page.getByLabel('Support name').fill('Emergency support');
  await page.getByLabel('Amount (GHS)', { exact: true }).fill('20');
  await page.getByRole('button', { name: 'Save welfare' }).click();
  await expect(page.getByRole('row', { name: /New Contributor/ })).toContainText('20.00');
});

test('keeps category changes in place and clears category-specific filters', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/welfare');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await page.getByLabel('Search recurring support').fill('monthly');
  await page.getByRole('combobox', { name: 'Payment status' }).click();
  await page.getByRole('option', { name: 'Outstanding', exact: true }).click();
  await page.getByRole('link', { name: 'Contributions', exact: true }).click();

  await expect(page).toHaveURL(/\/welfare\?category=contributions$/);
  await expect(page.getByLabel('Search contributions')).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Payment status' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Add contribution', exact: true })).toBeVisible();
});

test('offers a reset when a filter has no matching records', async ({ page }) => {
  await page.goto('/welfare?category=contributions');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await page.getByLabel('Search contributions').fill('not a contribution');

  await expect(page.getByText('No payments match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByLabel('Search contributions')).toHaveValue('');
});

test('keeps compact welfare records locally scrollable on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto('/welfare');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const scrollRegion = page.locator('.records-table-scroll');
  const footer = page.locator('.records-table-pagination');
  const paymentStatus = page.getByLabel('Payment status');

  await expect(paymentStatus).toBeVisible();
  await paymentStatus.focus();
  await paymentStatus.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Paid', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(scrollRegion).toBeVisible();
  await expect(footer).toBeVisible();

  const beforeScroll = await page.evaluate(() => {
    const scroll = document.querySelector<HTMLElement>('.records-table-scroll');
    const toolbar = document.querySelector<HTMLElement>('.welfare-toolbar');
    const header = document.querySelector<HTMLElement>('.welfare-records-table thead th');
    const footer = document.querySelector<HTMLElement>('.records-table-pagination');

    if (!scroll || !toolbar || !header || !footer) {
      throw new Error('The welfare register layout is incomplete.');
    }

    const toolbarRect = toolbar.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    const footerRect = footer.getBoundingClientRect();
    const scrollRect = scroll.getBoundingClientRect();

    return {
      footerTop: footerRect.top,
      headerBackground: getComputedStyle(header).backgroundColor,
      headerTop: headerRect.top,
      pageScrollY: window.scrollY,
      scrollClientHeight: scroll.clientHeight,
      scrollHeight: scroll.scrollHeight,
      scrollTop: scroll.scrollTop,
      scrollTopEdge: scrollRect.top,
      toolbarTop: toolbarRect.top
    };
  });

  expect(beforeScroll.scrollHeight).toBeGreaterThan(beforeScroll.scrollClientHeight);
  expect(beforeScroll.headerBackground).not.toBe('rgba(0, 0, 0, 0)');

  await scrollRegion.evaluate((scroll) => {
    scroll.scrollTop = scroll.scrollHeight;
  });

  const afterScroll = await page.evaluate(() => {
    const scroll = document.querySelector<HTMLElement>('.records-table-scroll');
    const toolbar = document.querySelector<HTMLElement>('.welfare-toolbar');
    const header = document.querySelector<HTMLElement>('.welfare-records-table thead th');
    const footer = document.querySelector<HTMLElement>('.records-table-pagination');

    if (!scroll || !toolbar || !header || !footer) {
      throw new Error('The welfare register layout is incomplete after scrolling.');
    }

    return {
      footerTop: footer.getBoundingClientRect().top,
      headerBottom: header.getBoundingClientRect().bottom,
      headerTop: header.getBoundingClientRect().top,
      pageScrollY: window.scrollY,
      scrollBottom: scroll.getBoundingClientRect().bottom,
      scrollTop: scroll.scrollTop,
      toolbarTop: toolbar.getBoundingClientRect().top
    };
  });

  expect(afterScroll.scrollTop).toBeGreaterThan(beforeScroll.scrollTop);
  expect(afterScroll.pageScrollY).toBe(beforeScroll.pageScrollY);
  expect(afterScroll.toolbarTop).toBe(beforeScroll.toolbarTop);
  expect(afterScroll.footerTop).toBe(beforeScroll.footerTop);
  expect(afterScroll.headerTop).toBe(beforeScroll.scrollTopEdge);
  expect(afterScroll.headerBottom).toBeLessThanOrEqual(afterScroll.scrollBottom);

  const frameEdges = await page.locator('.records-table-frame').evaluate((frame) => {
    const lastRow = frame.querySelector('tbody tr:last-child');
    const lastCell = lastRow?.querySelector('th, td');
    const footer = frame.querySelector('.records-table-pagination');

    if (!lastRow || !lastCell || !footer) throw new Error('Welfare records frame is incomplete.');

    return {
      lastCellBorder: getComputedStyle(lastCell).borderBottomWidth,
      footerBorder: getComputedStyle(footer).borderTopWidth,
      seam: Math.abs(lastRow.getBoundingClientRect().bottom - footer.getBoundingClientRect().top)
    };
  });

  expect(frameEdges.lastCellBorder).toBe('0px');
  expect(frameEdges.footerBorder).toBe('1px');
  expect(frameEdges.seam).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('2 / 2')).toBeVisible();
  await scrollRegion.evaluate((scroll) => {
    scroll.scrollTop = 0;
  });

  const frameBounds = (await page.locator('.records-table-frame').boundingBox())!;
  const bodyBounds = (await scrollRegion.boundingBox())!;
  const footerBounds = (await footer.boundingBox())!;
  const lastRowBounds = (await page
    .locator('.welfare-records-table tbody tr')
    .last()
    .boundingBox())!;

  expect(lastRowBounds.y + lastRowBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(bodyBounds.y + bodyBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(footerBounds.y + footerBounds.height).toBeCloseTo(
    frameBounds.y + frameBounds.height - 1,
    0
  );

  for (const width of [1440, 961]) {
    await page.setViewportSize({ width, height: 720 });
    for (const category of ['Recurring support', 'Emergency assistance', 'Contributions']) {
      const categoryLink = page.getByRole('link', { name: category, exact: true });

      await categoryLink.click();
      await expect(categoryLink).toHaveAttribute('aria-current', 'page');
      await expect(page.locator('.welfare-records-table tbody tr').first()).toBeVisible();
      const headers = page.locator('.welfare-records-table thead th');
      const widths = await headers.evaluateAll((cells) =>
        cells.map((cell) => cell.getBoundingClientRect().width)
      );
      const bodyWidths = await page
        .locator('.welfare-records-table tbody tr')
        .first()
        .locator('th, td')
        .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));

      expect(widths).toHaveLength(4);
      widths.forEach((columnWidth) => expect(columnWidth).toBeCloseTo(widths[0], 0));
      expect(bodyWidths).toHaveLength(4);
      bodyWidths.forEach((columnWidth) => expect(columnWidth).toBeCloseTo(widths[0], 0));
    }
  }
});

test('opens payment details from the person column and keeps quick payment separate', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 760 });
  await page.goto('/welfare');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const table = page.locator('.welfare-records-table');
  const rows = table.locator('tbody tr');

  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Description', exact: true })).toHaveCount(
    0
  );
  await expect(rows).toHaveCount(10);

  const paymentRow = rows
    .filter({ has: page.getByRole('button', { name: /^Mark as paid:/ }) })
    .first();
  const personCell = paymentRow.locator('[data-label="Person"]');
  const detailButton = personCell.getByRole('button');
  const paymentButton = paymentRow.getByRole('button', { name: /^Mark as paid:/ });

  await expect(detailButton).toHaveCount(1);
  await expect(paymentButton).toHaveCount(1);
  await expect(personCell).toContainText(/support/i);

  const rowBackground = await paymentRow.evaluate((row) => getComputedStyle(row).backgroundColor);

  await detailButton.hover();
  await expect(paymentRow).toHaveCSS('background-color', rowBackground);
  await expect(detailButton).toHaveCSS('font-weight', '400');
  await expect(detailButton).toHaveCSS('text-decoration-line', 'underline');
  await detailButton.click();

  const detailsDialog = page.getByRole('dialog', { name: 'Payment details' });

  await expect(detailsDialog).toBeVisible();
  await expect(detailsDialog).toContainText(
    'Synthetic demo record for exploring the connected welfare workflow.'
  );
  await page.keyboard.press('Escape');
  await expect(detailsDialog).not.toBeVisible();
  await expect(detailButton).toBeFocused();

  await paymentButton.click();
  await expect(detailsDialog).not.toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Record support payment' })).toBeVisible();
});

test('preserves payment details when the desktop-required notice appears', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/welfare');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  const detailButton = page.locator('.welfare-record-title').first();

  await detailButton.click();
  const details = page.getByRole('dialog', { name: 'Payment details' });

  await expect(details).toBeVisible();
  await page.setViewportSize({ width: 960, height: 640 });
  await expect(page.getByRole('dialog', { name: 'Desktop required' })).toBeVisible();
  await expect(details).toBeHidden();
  await page.setViewportSize({ width: 961, height: 900 });
  await expect(details).toBeVisible();
  await details.getByRole('button', { name: 'Close payment details' }).click();
  await expect(details).toBeHidden();
  await expect(detailButton).toBeFocused();
});
