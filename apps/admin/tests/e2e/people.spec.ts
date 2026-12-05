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

test('shows the people directory without the removed shared-prototype banner', async ({ page }) => {
  await page.goto('/people?view=classic');

  await expect(page.getByRole('heading', { name: 'People directory' })).toBeVisible();
  const pilotContext = page.getByLabel('Shared prototype limitations');

  await expect(pilotContext).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toBeVisible();
  await expect(page.locator('.people-directory th')).toHaveCount(4);
  await expect(page.locator('.people-directory th[scope="col"]')).toHaveCount(4);
});

test('uses directory totals as working type filters', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');

  const summary = page.getByRole('region', { name: 'Directory filters' });
  const next = page.getByRole('button', { name: 'Next' });

  await expect(summary).toBeVisible();
  await expect(summary.locator('[data-summary="directory"]')).toContainText('Total people');
  await expect(
    summary.locator('[data-summary="directory"]').getByText('25', { exact: true })
  ).toBeVisible();
  await expect(summary.locator('[data-summary="visitors"]')).toContainText('Visitors');
  await expect(summary.locator('[data-summary="first-timers"]')).toContainText('First-timers');
  await expect(summary.getByText('Neighbourhood heatmap')).toHaveCount(0);

  await next.click();
  await expect(page.getByText('11–20 of 25')).toBeVisible();
  await expect(page.getByText('2 / 3')).toBeVisible();

  const membership = page.getByRole('combobox', { name: 'Membership' });

  await membership.focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');

  await expect(page.locator('.people-directory tbody tr')).toHaveCount(10);
  await expect(page.getByText('1–10 of 16')).toBeVisible();
  await expect(page.getByText('1 / 2')).toBeVisible();
  await expect(membership).toHaveText('Not members');
  await expect(page.getByRole('button', { name: 'Clear filters' })).toBeVisible();

  await membership.click();
  await page.getByRole('option', { name: 'Visitors', exact: true }).click();
  await expect(membership).toHaveText('Visitors');
  await expect(summary.locator('[data-summary="visitors"]')).toHaveAttribute(
    'aria-pressed',
    'true'
  );

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(summary.locator('[data-summary="directory"]')).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByRole('combobox', { name: 'Membership' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);

  const pageLayout = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth
  }));

  expect(pageLayout.documentWidth).toBeLessThanOrEqual(pageLayout.viewportWidth);
});

test('uses a decorative profile placeholder beside each visible person name', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');

  const avatars = page.locator('.people-directory .person-avatar');

  await expect(avatars).toHaveCount(10);
  await expect(avatars.first()).toHaveAttribute('aria-hidden', 'true');
  expect(await avatars.first().textContent()).toBe('');
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toBeVisible();
});

test('opens a person record from the whole directory row', async ({ page }) => {
  await page.goto('/people?view=classic');

  const amaRow = page.getByRole('link', { name: 'Open Ama Owusu' });

  await amaRow.click();
  await expect(page).toHaveURL(/\/people\/ama-owusu$/);
  await expect(page.getByRole('heading', { name: 'Ama Owusu' })).toBeVisible();
});

test('uses a profile placeholder and a quiet bottom membership note on person records', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people/kojo-boateng');

  const detailPage = page.locator('.person-detail-page');
  const avatar = detailPage.locator('.person-heading .person-avatar');
  const note = detailPage.locator('.membership-note');

  await expect(avatar).toHaveAttribute('aria-hidden', 'true');
  await expect(avatar).toHaveCSS('width', '72px');
  await expect(page.getByText('Not a member', { exact: true })).toBeVisible();
  await expect(page.locator('.person-summary .status')).toHaveCount(0);
  await expect(note).toContainText('Membership is recorded only after church recognition.');
  await expect(note).toHaveCSS('border-left-width', '0px');

  const layout = await page.evaluate(() => {
    const pageSection = document.querySelector<HTMLElement>('.person-detail-page');
    const note = document.querySelector<HTMLElement>('.membership-note');

    return {
      noteBottom: note?.getBoundingClientRect().bottom ?? 0,
      pageBottom: pageSection?.getBoundingClientRect().bottom ?? 0
    };
  });

  expect(layout.noteBottom).toBeCloseTo(layout.pageBottom, 1);
});

test('collapses desktop navigation while preserving active module semantics', async ({ page }) => {
  await page.setViewportSize({ width: 961, height: 800 });
  await page.goto('/people?view=classic');

  const toggle = page.getByRole('button', { name: 'Collapse application navigation' });

  await toggle.click();

  await expect(page.getByRole('button', { name: 'Expand application navigation' })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'People and Membership', exact: true })
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Attendance' })).toHaveAttribute(
    'href',
    '/attendance'
  );

  const reports = page.getByRole('link', { name: 'Reports' });

  await expect(reports).toHaveAttribute('href', '/reports');
  await expect(reports).not.toHaveAttribute('aria-current');
  await expect(page.locator('#application-sidebar a[href^="/planned/"]')).toHaveCount(0);
  await expect(page.getByText(/Coming later|Planned next/)).toHaveCount(0);

  const sidebar = page.locator('#application-sidebar');
  const content = page.locator('#main-content');

  await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeCloseTo(72, 0);
  await expect.poll(async () => (await content.boundingBox())?.x ?? 0).toBeCloseTo(72, 0);

  const layout = await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('#main-content');

    return {
      clipPath: content ? getComputedStyle(content).clipPath : '',
      documentWidth: document.documentElement.scrollWidth,
      transform: content ? getComputedStyle(content).transform : '',
      viewportWidth: document.documentElement.clientWidth
    };
  });

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
  expect(layout.transform).toBe('none');
  expect(layout.clipPath).toBe('none');

  const welfare = page.getByRole('link', { name: 'Welfare' });

  await expect(welfare).toHaveAttribute('href', '/welfare');
  await expect(welfare).not.toHaveAttribute('aria-current');

  await welfare.hover();
  const welfareTooltip = welfare.locator('.nav-tooltip');

  await expect(welfareTooltip).toBeVisible();
  await expect(welfareTooltip).toHaveAttribute('aria-hidden', 'true');
  await expect(welfareTooltip).toHaveCSS('opacity', '1');

  const collapsedGeometry = await page.evaluate(() => {
    const activeLink = document.querySelector<HTMLElement>('.nav-link.active');
    const activeIcon = activeLink?.querySelector<HTMLElement>('svg');
    const sidebar = document.querySelector<HTMLElement>('#application-sidebar');
    const tooltip = Array.from(
      document.querySelectorAll<HTMLElement>('.nav-link .nav-tooltip')
    ).find((element) => element.textContent?.includes('Welfare'));

    return {
      activeDotColor: activeLink ? getComputedStyle(activeLink, '::before').backgroundColor : '',
      activeDotLeft: activeLink ? getComputedStyle(activeLink, '::before').left : '',
      activeDotWidth: activeLink ? getComputedStyle(activeLink, '::before').width : '',
      activeIconLeft: activeIcon?.getBoundingClientRect().left ?? 0,
      activeLinkLeft: activeLink?.getBoundingClientRect().left ?? 0,
      sidebarRight: sidebar?.getBoundingClientRect().right ?? 0,
      tooltipLeft: tooltip?.getBoundingClientRect().left ?? 0
    };
  });

  expect(collapsedGeometry.activeDotColor).toBe('rgb(184, 99, 69)');
  expect(
    Number.parseFloat(collapsedGeometry.activeDotLeft) +
      Number.parseFloat(collapsedGeometry.activeDotWidth)
  ).toBeLessThan(collapsedGeometry.activeIconLeft - collapsedGeometry.activeLinkLeft);
  expect(collapsedGeometry.tooltipLeft).toBeGreaterThan(collapsedGeometry.sidebarRight);

  await expect(welfare).toHaveCSS('opacity', '1');

  await expect(sidebar.getByText('Refresh resets every sample record.')).toHaveCount(0);
  await expect(page.locator('.pilot-context')).toHaveCount(0);
});

test('keeps sidebar groups compact and reserves its footer for the administrator', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');

  const sidebar = page.locator('#application-sidebar');
  const groups = sidebar.locator('.navigation-group');
  const account = sidebar.locator('.administrator-account');

  await expect(groups).toHaveCount(4);
  await expect(account.locator('.administrator-avatar')).toHaveCSS('width', '40px');
  await expect(account.getByRole('button', { name: 'Open administrator menu' })).toHaveCSS(
    'min-height',
    '56px'
  );
  await account.getByRole('button', { name: 'Open administrator menu' }).click();
  await expect(account.getByRole('menuitem', { name: 'Log out' })).toBeVisible();

  const groupGaps = await page.evaluate(() => {
    const groups = Array.from(document.querySelectorAll<HTMLElement>('.navigation-group'));

    return groups.slice(1).map((group, index) => {
      const previous = groups[index].getBoundingClientRect();
      const current = group.getBoundingClientRect();

      return current.top - previous.bottom;
    });
  });

  expect(Math.max(...groupGaps)).toBeLessThanOrEqual(24);
  const accountBox = await account.boundingBox();

  expect((accountBox?.y ?? 0) + (accountBox?.height ?? 0)).toBeLessThanOrEqual(900);
});

test('redirects a direct unavailable module URL to the active workspace', async ({ page }) => {
  await page.goto('/planned/attendance');

  await expect(page).toHaveURL(/\/home-v2$/);
});

test('animates active sidebar navigation while respecting reduced motion', async ({ page }) => {
  await page.goto('/people?view=classic');

  const activeLink = page.locator('#application-sidebar .nav-link.active');
  const activeCopy = activeLink.locator('.nav-copy');

  await expect(activeCopy).toHaveCSS('animation-name', 'sidebar-active-content');

  const indicatorAnimation = await activeLink.evaluate(
    (element) => getComputedStyle(element, '::before').animationName
  );

  expect(indicatorAnimation).toBe('sidebar-active-indicator');

  await page.getByRole('link', { name: 'Church settings' }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.locator('#application-sidebar .nav-link.active .nav-copy')).toHaveCSS(
    'animation-name',
    'sidebar-active-content'
  );

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/people?view=classic');

  await expect(page.locator('#application-sidebar .nav-link.active .nav-copy')).toHaveCSS(
    'animation-name',
    'none'
  );
});

test('settles desktop navigation immediately when reduced motion is requested', async ({
  page
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/people?view=classic');

  await expect(page.locator('#main-content')).toHaveCSS('transition-duration', '1e-05s');
  await page.getByRole('button', { name: 'Collapse application navigation' }).click();
  await expect(page.locator('.app-shell')).toHaveClass(/sidebar-collapsed/);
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

  await expect(page).toHaveURL(/\/home-v2$/);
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

test('uses the app-native membership combobox and truthful first-page directory controls', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const membership = page.getByRole('combobox', { name: 'Membership' });

  await membership.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await expect(membership).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');

  await expect(page.getByText('1–10 of 16')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Kojo Boateng' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toHaveCount(0);
  await expect(page.getByText('Rows per page')).toHaveCount(0);
  await expect(page.getByText('1 / 2')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Next' })).toBeEnabled();
});

test('pages through the complete 25-person directory with truthful ranges and bounds', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');

  const previous = page.getByRole('button', { name: 'Previous' });
  const next = page.getByRole('button', { name: 'Next' });

  await expect(page.getByText('1–10 of 25')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toBeVisible();
  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();

  await next.click();
  await expect(page.getByText('11–20 of 25')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Abena Osei' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toHaveCount(0);
  await expect(previous).toBeEnabled();
  await expect(next).toBeEnabled();

  await next.click();
  await expect(page.getByText('21–25 of 25')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Peter Boateng' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Abena Osei' })).toHaveCount(0);
  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
});

test('anchors the sample import prompt to the bottom of the directory workspace', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/people?view=classic');

  const summary = page.getByRole('region', { name: 'Directory filters' });
  const importPrompt = page.locator('.directory-page .import-prompt');

  await summary.locator('[data-summary="first-timers"]').click();
  await expect(page.locator('.people-directory tbody tr')).toHaveCount(1);
  await expect(page.getByText('1–1 of 1')).toBeVisible();
  await expect(importPrompt).toHaveCSS('position', 'static');

  const footerPosition = await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('#main-content');
    const directoryPanel = document.querySelector<HTMLElement>('.directory-page > .panel');
    const pagination = document.querySelector<HTMLElement>('.directory-page .directory-pagination');
    const prompt = document.querySelector<HTMLElement>('.directory-page .import-prompt');

    return {
      contentBottom: content?.getBoundingClientRect().bottom ?? 0,
      panelBottom: directoryPanel?.getBoundingClientRect().bottom ?? 0,
      paginationBottom: pagination?.getBoundingClientRect().bottom ?? 0,
      promptBottom: prompt?.getBoundingClientRect().bottom ?? 0
    };
  });

  expect(footerPosition.promptBottom).toBeCloseTo(footerPosition.contentBottom, 0);
  expect(
    Math.abs(footerPosition.paginationBottom - (footerPosition.panelBottom - 16))
  ).toBeLessThanOrEqual(1);
});

test('keeps fixed ten-row pagination on a tall desktop while keeping the directory footer visible', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/people?view=classic');

  const importPrompt = page.locator('.directory-page .import-prompt');
  const importAction = importPrompt.getByRole('link', { name: 'Import people' });
  const motif = page.locator('.content-motif');

  await expect
    .poll(async () => (await page.locator('.people-directory tbody tr').count()) > 0)
    .toBe(true);
  await expect(page.locator('.people-directory tbody tr')).toHaveCount(10);
  await expect(page.getByText('1–10 of 25')).toBeVisible();
  await expect(importPrompt).toBeVisible();
  await expect(importAction).toBeVisible();
  await expect(motif).toHaveCSS('overflow', 'clip');

  const fittedLayout = await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('#main-content');
    const footer = document.querySelector<HTMLElement>('.directory-page .import-prompt');
    const action = footer?.querySelector<HTMLElement>('.button');

    return {
      actionRight: action?.getBoundingClientRect().right ?? 0,
      contentRight: content?.getBoundingClientRect().right ?? 0,
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth
    };
  });

  expect(fittedLayout.documentWidth).toBeLessThanOrEqual(fittedLayout.viewportWidth);
  expect(fittedLayout.actionRight).toBeGreaterThan(fittedLayout.contentRight - 72);
});

test('keeps fixed desktop pagination through resizing and falls back to document scroll', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');

  const tableRows = page.locator('.people-directory tbody tr');

  await expect(tableRows).toHaveCount(10);

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('11–20 of 25')).toBeVisible();
  await expect(page.getByText('2 / 3')).toBeVisible();
  const firstVisibleBeforeResize = await tableRows.first().locator('.person-name').textContent();

  await page.setViewportSize({ width: 1280, height: 620 });
  await expect(tableRows).toHaveCount(10);
  await expect(page.getByText('11–20 of 25')).toBeVisible();
  await expect(page.getByText('2 / 3')).toBeVisible();
  await expect(tableRows.first().locator('.person-name')).toHaveText(
    firstVisibleBeforeResize ?? ''
  );

  await page.setViewportSize({ width: 1280, height: 360 });
  await expect
    .poll(async () => {
      return page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight);
    })
    .toBe(true);
  await expect(page.locator('.directory-page .table-wrap')).toHaveCSS('overflow', 'visible');
});

test('uses a single thin forest focus cue for directory inputs and comboboxes', async ({
  page
}) => {
  await page.goto('/people?view=classic');

  const search = page.getByLabel('Search people');
  const membership = page.getByRole('combobox', { name: 'Membership' });

  const searchHeightBeforeFocus = await search.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  const membershipHeightBeforeFocus = await membership.evaluate(
    (element) => element.getBoundingClientRect().height
  );

  await search.focus();
  await expect(search).toHaveCSS('outline-style', 'solid');
  await expect(search).toHaveCSS('outline-color', 'rgb(184, 99, 69)');
  await expect(search).toHaveCSS('border-top-width', '2px');
  await expect(search).toHaveCSS('border-top-color', 'rgb(184, 99, 69)');
  await expect(search).toHaveJSProperty('offsetHeight', Math.round(searchHeightBeforeFocus));

  await membership.focus();
  await expect(membership).toHaveCSS('outline-style', 'solid');
  await expect(membership).toHaveCSS('outline-color', 'rgb(184, 99, 69)');
  await expect(membership).toHaveCSS('border-top-width', '2px');
  await expect(membership).toHaveCSS('border-top-color', 'rgb(184, 99, 69)');
  await expect(membership).toHaveJSProperty(
    'offsetHeight',
    Math.round(membershipHeightBeforeFocus)
  );
});

test('keeps the desktop rail sized to the viewport while the directory manages its own height', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/people?view=classic');

  const appShell = page.locator('.app-shell');
  const sidebar = page.locator('#application-sidebar');
  const tableWrap = page.locator('.directory-page .table-wrap');
  const header = page.locator('.people-directory th').first();

  await expect(appShell).toHaveCSS('overflow-x', 'clip');
  await expect(sidebar).toHaveCSS('position', 'sticky');
  await expect(sidebar.locator('.navigation')).toHaveCSS('overflow-y', 'auto');
  await expect(tableWrap).toHaveCSS('overflow', 'visible');
  await expect(header).toHaveCSS('position', 'sticky');
  await sidebar.getByRole('link', { name: 'Church settings' }).scrollIntoViewIfNeeded();
  await expect(sidebar.getByRole('link', { name: 'Church settings' })).toBeVisible();
  await sidebar.getByRole('button', { name: 'Open administrator menu' }).scrollIntoViewIfNeeded();
  await expect(sidebar.getByRole('button', { name: 'Open administrator menu' })).toBeVisible();

  expect((await sidebar.boundingBox())?.height).toBeCloseTo(720, 0);
});

test('scrolls a constrained desktop sidebar to its lower communication areas', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 360 });
  await page.goto('/people?view=classic');

  const sidebar = page.locator('#application-sidebar');
  const navigation = sidebar.getByRole('navigation', { name: 'Product areas' });
  const settings = sidebar.getByRole('link', { name: 'Church settings' });

  await expect(navigation).toHaveCSS('overflow-y', 'auto');
  await expect
    .poll(() => navigation.evaluate((element) => element.scrollHeight > element.clientHeight))
    .toBe(true);
  await settings.focus();
  await expect(settings).toBeInViewport();
  await expect.poll(() => navigation.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  await sidebar.getByRole('button', { name: 'Collapse application navigation' }).click();
  await settings.focus();
  await expect(settings).toBeInViewport();
  await expect.poll(() => navigation.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(settings).toHaveAttribute('href', '/settings');

  for (const height of [768, 740]) {
    await page.setViewportSize({ width: 1280, height });
    await settings.focus();
    await expect(settings).toBeInViewport();
    const link = (await settings.boundingBox())!;
    const nav = (await navigation.boundingBox())!;

    expect(link.y + link.height).toBeLessThanOrEqual(nav.y + nav.height + 1);
  }
});

test('uses dense directory controls on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/people?view=classic');

  await expect(page.getByLabel('Search people')).toHaveCSS('font-size', '14px');
  await expect(page.getByLabel('Search people')).toHaveCSS('min-height', '40px');
  await expect(page.locator('.people-directory tbody td').first()).toHaveCSS('padding-top', '8px');

  const desktopControlWidths = await page.evaluate(() => {
    const search = document.querySelector<HTMLElement>('#directory-search');
    const membership = document.querySelector<HTMLElement>('#membership-filter');

    return {
      membershipWidth: membership?.getBoundingClientRect().width ?? 0,
      searchWidth: search?.getBoundingClientRect().width ?? 0
    };
  });

  expect(desktopControlWidths.membershipWidth).toBeGreaterThanOrEqual(160);
  expect(desktopControlWidths.membershipWidth).toBeLessThan(desktopControlWidths.searchWidth);
});

test('does not repeat the People and Membership context after child-page breadcrumbs', async ({
  page
}) => {
  for (const route of ['/people/add', '/people/import', '/people/kojo-boateng']) {
    await page.goto(route);
    await expect(page.locator('.page-head .eyebrow')).toHaveCount(0);
    await expect(page.locator('.breadcrumb')).toContainText('People & Membership');
  }
});

test('cancels an active membership option with Escape without changing the directory', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const membership = page.getByRole('combobox', { name: 'Membership' });

  await membership.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(membership).toHaveText('All people');
  await expect(membership).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('1–10 of 25')).toBeVisible();
  await expect(membership).toBeFocused();
});

test('commits a membership option with Tab and moves to the next natural focus target', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const membership = page.getByRole('combobox', { name: 'Membership' });

  await membership.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Tab');

  await expect(membership).toHaveText('Members');
  await expect(membership).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('1–9 of 9')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open Ama Owusu' })).toBeFocused();
});

test('closes the membership listbox when a pointer lands outside it without committing', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/people?view=classic');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);

  const membership = page.getByRole('combobox', { name: 'Membership' });

  await membership.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.getByRole('heading', { name: 'People directory' }).click();

  await expect(membership).toHaveText('All people');
  await expect(membership).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('1–10 of 25')).toBeVisible();
});

test('does not render stray delimiters after People action groups', async ({ page }) => {
  for (const route of ['/people/add', '/people/import', '/people/kojo-boateng']) {
    await page.goto(route);

    const hasStrayDelimiter = await page
      .locator('.form-actions, .dialog-actions, .person-summary')
      .evaluateAll((elements) =>
        elements.some((element) =>
          Array.from(element.childNodes).some(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === '>'
          )
        )
      );

    expect(hasStrayDelimiter).toBe(false);
  }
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

test('records then corrects a membership record with a removal note', async ({ page }) => {
  await page.goto('/people/kojo-boateng');

  await page.getByRole('link', { name: 'Record membership' }).click();
  await expect(page).toHaveURL('/people/kojo-boateng/membership');
  await expect(page.getByRole('link', { name: 'Kojo Boateng', exact: true })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Membership recording progress' })).toBeVisible();
  await expect(page.getByText('1 Assimilation')).toHaveAttribute('aria-current', 'step');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByLabel('Assimilation completion date')).toBeFocused();
  await page.getByLabel('Assimilation completion date').fill('01/09/2026');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText('2 Recognition')).toHaveAttribute('aria-current', 'step');
  await page.getByLabel('Membership recognition date').fill('30/09/2026');
  await page.getByLabel('Certificate or register reference').fill('Recognition register, 2026');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('Assimilation completion date')).toHaveValue('01/09/2026');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Save membership record' }).click();
  await expect(page.getByText('Membership record saved.')).toBeVisible();
  await expect(page.getByText('1 Sept 2026', { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('region', { name: 'Relationship roadmap' }).getByText('30 Sept 2026', {
      exact: true
    })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Correct membership' }).click();
  await expect(page).toHaveURL('/people/kojo-boateng/membership');
  await page.getByRole('button', { name: 'Mark as not recorded' }).click();
  await page.getByLabel('Correction note').fill('Recorded against the wrong person.');
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Confirm membership correction' })).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('Correction note')).toBeFocused();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Mark as not recorded' }).click();

  await expect(page.getByText('Membership correction saved.')).toBeVisible();
  await expect(
    page.getByText('Recorded against the wrong person.', { exact: true }).first()
  ).toBeVisible();
});

test('edits a person without changing their membership record', async ({ page }) => {
  await page.goto('/people/ama-owusu');

  await page.getByRole('link', { name: 'Edit person' }).click();
  await page.getByLabel('Full name').fill('Ama Serwaa');
  await page.getByLabel('Neighbourhood').fill('Korle Bu');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByText('Person details saved.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ama Serwaa' })).toBeVisible();
  await expect(page.getByText('Korle Bu')).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Member Current 14 Aug 2025' })
  ).toBeVisible();
  await expect(page.getByText('Recognition register, 2025', { exact: true }).last()).toBeVisible();
});

test('keeps invalid person edits available for correction', async ({ page }) => {
  await page.goto('/people/kojo-boateng/edit');

  await page.getByLabel('Full name').fill('Kojo Boateng');
  await page.getByLabel('Phone number').fill('024 700');
  await page.getByRole('button', { name: 'Save changes' }).click();

  await expect(page.getByText('Please correct the highlighted fields.')).toBeVisible();
  await expect(page.getByLabel('Phone number')).toHaveValue('024 700');
  await expect(page.getByLabel('Phone number')).toBeFocused();
});

test('keeps profile actions inline on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/people/kojo-boateng');

  const desktopActions = await page.locator('.person-actions').evaluate((element) => {
    const [edit, record] = Array.from(element.children).map((child) =>
      child.getBoundingClientRect()
    );

    return { editTop: edit.top, recordTop: record.top };
  });

  expect(desktopActions.editTop).toBeCloseTo(desktopActions.recordTop, 0);
});

test('floats the membership calendar without changing the form layout', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/people/kojo-boateng');
  await page.getByRole('link', { name: 'Record membership' }).click();
  await page.getByLabel('Assimilation completion date').fill('01/09/2026');
  await page.getByRole('button', { name: 'Continue' }).click();

  const before = await page.locator('.membership-workflow-form').evaluate((form) => {
    const reference = document.getElementById('evidence')?.getBoundingClientRect();

    return { height: form.getBoundingClientRect().height, referenceTop: reference?.top };
  });

  await page.getByRole('button', { name: 'Open calendar' }).click();

  await expect(page.locator('dialog[open]')).toHaveCount(0);

  const calendar = page.getByRole('dialog', { name: 'Calendar' });

  await expect(calendar).toBeVisible();

  const after = await page.locator('.membership-workflow-form').evaluate((form) => {
    const reference = document.getElementById('evidence')?.getBoundingClientRect();
    const popup = form.querySelector<HTMLElement>('.eglise-date-picker-popup');

    return {
      height: form.getBoundingClientRect().height,
      popupZIndex: popup ? Number.parseInt(getComputedStyle(popup).zIndex, 10) : 0,
      referenceTop: reference?.top
    };
  });

  expect(after.height).toBeCloseTo(before.height, 0);
  expect(after.referenceTop).toBeCloseTo(before.referenceTop ?? 0, 0);
  expect(after.popupZIndex).toBeGreaterThan(4);
});

test('shows adjacent-month calendar dates as disabled context', async ({ page }) => {
  await page.goto('/people/kojo-boateng/membership');
  await page.getByRole('button', { name: 'Open calendar' }).click();

  const calendar = page.getByRole('dialog', { name: 'Calendar' });
  const adjacentMonthDate = calendar
    .locator('.eglise-date-picker-grid button.outside-month')
    .first();

  await expect(adjacentMonthDate).toBeDisabled();
  await expect(adjacentMonthDate).toHaveAttribute('tabindex', '-1');
  await expect(adjacentMonthDate).toHaveCSS('cursor', 'not-allowed');

  await adjacentMonthDate.evaluate((button) => (button as HTMLButtonElement).click());

  await expect(calendar).toBeVisible();
  await expect(page.getByLabel('Assimilation completion date')).toHaveValue('');
});

test('moves between months without making adjacent dates selectable', async ({ page }) => {
  await page.goto('/people/kojo-boateng/membership');
  await page.getByRole('button', { name: 'Open calendar' }).click();

  const calendar = page.getByRole('dialog', { name: 'Calendar' });
  const previousMonth = new Date();

  previousMonth.setMonth(previousMonth.getMonth() - 1);

  await calendar.getByRole('button', { name: 'Previous period' }).click();
  await expect(calendar.locator('.eglise-date-picker-grid')).toHaveAttribute(
    'aria-label',
    previousMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  );
  await expect(
    calendar.locator('.eglise-date-picker-grid button.outside-month').first()
  ).toBeDisabled();
});

test('guards calendar selections before leaving membership recording', async ({ page }) => {
  await page.goto('/people/kojo-boateng/membership');
  await page.getByRole('button', { name: 'Open calendar' }).click();
  await page.locator('.eglise-date-picker-grid button[aria-current="date"]').click();
  await page.getByRole('link', { name: 'Cancel' }).click();

  await expect(page.getByRole('heading', { name: 'Leave membership recording?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep recording' }).click();
  await expect(page.getByLabel('Assimilation completion date')).not.toHaveValue('');
});

test('requires Assimilation before recording membership', async ({ page }) => {
  await page.goto('/people/kojo-boateng');

  await page.getByRole('link', { name: 'Record membership' }).click();
  await page.getByLabel('Assimilation completion date').fill('30/09/2026');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Membership recognition date').fill('01/09/2026');
  await page.getByLabel('Certificate or register reference').fill('Recognition register, 2026');
  await page.getByRole('button', { name: 'Save membership record' }).click();

  await expect(
    page.getByText('Membership recognition cannot be before Assimilation is completed.')
  ).toBeVisible();
  await expect(page.getByLabel('Membership recognition date')).toHaveAttribute(
    'aria-invalid',
    'true'
  );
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

  await page.getByRole('button', { name: 'Open administrator menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Leave unsaved entry?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep editing' }).click();

  await expect(page).toHaveURL(/\/people\/add$/);
  await expect(page.locator('#application-sidebar')).toContainText('Ama Owusu');
  await expect(page.getByLabel('Full name')).toHaveValue('Unsaved Person');

  await page.getByRole('button', { name: 'Open administrator menu' }).click();
  await page.getByRole('menuitem', { name: 'Log out' }).click();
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
