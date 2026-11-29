import { expect, test, type Locator, type Page } from '@playwright/test';

const sessionKey = 'eglise-prototype-session-v1';
const prototypeStoreKey = 'eglise-feedback-prototype-v1:prototype%3Aeglise';

test.beforeEach(async ({ page }) => {
  await page.addInitScript((key) => {
    if (localStorage.getItem(key)) return;

    localStorage.setItem(
      key,
      JSON.stringify({
        administrator: { email: 'admin@eglise.test', name: 'Ama Owusu' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
  }, sessionKey);
});

async function changeAdministrator(page: Page, email: string, name: string) {
  await page.evaluate(
    ({ key, email, name }) => {
      const session = JSON.parse(localStorage.getItem(key)!);

      localStorage.setItem(key, JSON.stringify({ ...session, administrator: { email, name } }));
    },
    { key: sessionKey, email, name }
  );
  await page.reload();
}

async function createCase(inbox: Locator, subject: string, message: string) {
  await inbox.getByRole('button', { name: 'New feedback', exact: true }).click();
  await inbox.getByLabel('Subject').fill(subject);
  await inbox.getByLabel('Message').fill(message);
  await inbox.getByRole('button', { name: 'Send feedback', exact: true }).click();
}

async function seedFeedbackInbox(page: Page, count = 11): Promise<void> {
  const details = Object.fromEntries(
    Array.from({ length: count }, (_, index) => {
      const number = String(index + 1).padStart(2, '0');
      const id = `seed-feedback-${number}`;
      const updatedAt = `2026-11-${String(28 - index).padStart(2, '0')}T12:00:00.000Z`;

      return [
        id,
        {
          activityVersion: 1,
          authorUserId: 'seed-reader@eglise.test',
          baselineActivityVersion: 0,
          item: {
            authorName: 'Seed Reader',
            body: `Seed message ${number} keeps this thread interchangeable.`,
            createdAt: updatedAt,
            id,
            isUnread: false,
            resolvedAt: null,
            source: 'attendance',
            subject: `Seed feedback ${number}`,
            type: 'issue',
            updatedAt
          },
          replies: [],
          replyAuthorUserIds: {}
        }
      ];
    })
  );
  const store = {
    details,
    mutationsByUser: {},
    readReceiptsByUser: {},
    version: 3
  };

  await page.addInitScript(
    ({ key, value }) => {
      if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(value));
    },
    { key: prototypeStoreKey, value: store }
  );
}

test('opens a dedicated Feedback page and restores an inbox draft across navigation and reload', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/welfare');
  const header = page.locator('.mobile-topbar');
  const launcher = header.getByRole('link', { name: 'Feedback', exact: true });

  await expect(launcher).toHaveAttribute('href', '/feedback?source=welfare');
  expect((await launcher.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await launcher.click();
  await expect(page.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible();
  await expect(page.getByTestId('feedback-workspace')).toBeVisible();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  const filters = page.getByRole('navigation', { name: 'Feedback status' });

  await filters.getByRole('link', { name: 'Open', exact: true }).click();
  await expect(page.getByText('No open feedback yet.')).toBeVisible();
  await filters.getByRole('link', { name: 'All', exact: true }).click();
  await expect(page.getByText('No feedback yet.')).toBeVisible();
  await page.getByRole('button', { name: 'New feedback' }).click();
  await expect(page.getByRole('combobox', { name: 'Area', exact: true })).toContainText('Welfare');
  const subject = page.getByLabel('Subject');
  const message = page.getByLabel('Message');

  const compose = page.locator('.feedback-form');

  await expect(compose).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(compose).toHaveCSS('padding-inline-start', '0px');
  await expect(message).toHaveCSS('resize', 'none');
  await subject.fill('Suggestions for the welfare form');
  await message.fill('The amount list could be easier to scan.');
  await page.reload();
  await expect(message).toHaveValue('The amount list could be easier to scan.');
  await page.goBack();
  await expect(page.getByRole('button', { name: 'New feedback' })).toBeVisible();
  await page.goForward();
  await expect(subject).toHaveValue('Suggestions for the welfare form');
  await page.screenshot({ path: 'test-results/feedback-compose-390.png' });
  await page.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await expect(page.getByRole('link', { name: /Suggestions for the welfare form/ })).toBeVisible();
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 1280, height: 720 }
]) {
  test(`centres the first-use feedback empty state at ${viewport.width}x${viewport.height}`, async ({
    page
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/feedback');

    const workspace = page.getByTestId('feedback-workspace');
    const filters = page.getByRole('navigation', { name: 'Feedback status' });
    const emptyState = page.locator('.feedback-empty-state');

    // Wait for the client-side inbox request and its empty-state action to hydrate.
    await expect(workspace).toBeVisible();
    await expect(emptyState.getByRole('heading', { name: 'No feedback yet.' })).toBeVisible();
    await expect(filters).toBeVisible();
    await expect(page.getByRole('button', { name: 'New feedback', exact: true })).toHaveCount(1);
    await expect(
      emptyState.getByRole('button', { name: 'New feedback', exact: true })
    ).toBeVisible();

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      viewport.width
    );
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      viewport.height
    );

    await filters.getByRole('link', { name: 'Open', exact: true }).click();
    await expect(emptyState.getByRole('heading', { name: 'No open feedback yet.' })).toBeVisible();
    await expect(
      emptyState.getByRole('link', { name: 'View all feedback', exact: true })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'New feedback', exact: true })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(
      viewport.height
    );
  });
}

for (const width of [320, 960]) {
  test(`respects unsaved changes when following Feedback from the drawer at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/welfare/new?from=pilot#entry');
    await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
    const name = page.getByLabel('Support name');
    const menu = page.getByRole('button', { name: 'Menu', exact: true });
    const feedback = page
      .getByRole('dialog', { name: 'Navigate' })
      .getByRole('link', { name: 'Feedback', exact: true });
    const confirmation = page.getByRole('dialog', { name: 'Leave without saving?' });

    await name.fill('Immediate food support');
    await menu.click();
    await feedback.click();
    await confirmation.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page).toHaveURL(/\/welfare\/new\?from=pilot#entry$/);
    await expect(name).toHaveValue('Immediate food support');
    await expect(menu).toBeFocused();
    await menu.click();
    await feedback.click();
    await confirmation.getByRole('button', { name: 'Discard changes' }).click();
    await expect(page).toHaveURL(/\/feedback\?source=welfare$/);
    await expect(page.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    );
  });
}

test('counts unseen cases per reader and preserves the conversation across desktop and mobile', async ({
  page
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/people');
  const sidebar = page.locator('.sidebar');
  const feedback = sidebar.getByRole('link', { name: 'Feedback', exact: true });
  const inbox = page.getByRole('main');

  await feedback.click();
  await createCase(inbox, 'Directory feedback', 'Please clarify the membership filter.');
  await createCase(inbox, 'Mobile attendance', 'Please keep the check-in list on one screen.');
  await page.goto('/people');
  await expect(feedback).not.toContainText(/[1-9]/);

  await changeAdministrator(page, 'reader@eglise.test', 'Kojo Boateng');
  await expect(feedback).toContainText('2');
  await feedback.click();
  await inbox.getByRole('link', { name: /Directory feedback/i }).click();
  await expect(
    inbox.getByText('Please clarify the membership filter.', { exact: true })
  ).toBeVisible();
  const threadUrl = page.url();

  await page.reload();
  await expect(page).toHaveURL(threadUrl);
  await expect(
    inbox.getByText('Please clarify the membership filter.', { exact: true })
  ).toBeVisible();
  await inbox.getByLabel('Reply', { exact: true }).fill('I agree. The filter is hard to find.');
  await inbox.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(
    inbox.getByText('I agree. The filter is hard to find.', { exact: true })
  ).toBeVisible();
  await inbox.getByLabel('Reply', { exact: true }).fill('The same happens on the People summary.');
  await inbox.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(
    inbox.getByText('The same happens on the People summary.', { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-thread-1440.png' });
  await page.goto('/people');
  await expect(feedback).toContainText('1');

  await changeAdministrator(page, 'admin@eglise.test', 'Ama Owusu');
  await expect(feedback).toContainText('1');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const drawerEntry = page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('link', { name: 'Feedback', exact: true });

  await expect(drawerEntry).toContainText('1');
  await drawerEntry.click();
  await inbox.getByRole('link', { name: /Directory feedback/i }).click();
  await expect(
    inbox.getByText('I agree. The filter is hard to find.', { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-thread-390.png' });
  const markResolved = inbox.getByRole('button', { name: 'Mark resolved' });
  const keepOpen = inbox.getByRole('button', { name: 'Keep open' });

  await markResolved.click();
  await expect(keepOpen).toBeFocused();
  await expect(inbox.getByText('Resolve this feedback?', { exact: true })).toBeVisible();
  await keepOpen.click();
  await expect(markResolved).toBeFocused();
  await markResolved.click();
  await inbox.getByRole('button', { name: 'Resolve feedback' }).click();
  await expect(page.getByRole('dialog').getByText('Resolved', { exact: true })).toBeVisible();
  await page.goto('/people');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(drawerEntry).not.toContainText(/[1-9]/);

  await page.setViewportSize({ width: 1440, height: 960 });
  await changeAdministrator(page, 'reader@eglise.test', 'Kojo Boateng');
  await feedback.click();
  await inbox.getByRole('link', { name: /Directory feedback/i }).click();
  await inbox.getByLabel('Reply', { exact: true }).fill('Confirmed after the update.');
  await inbox.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(inbox.getByText('Confirmed after the update.', { exact: true })).toBeVisible();

  await page.goto('/people');
  await changeAdministrator(page, 'admin@eglise.test', 'Ama Owusu');
  await page.getByRole('button', { name: 'Collapse application navigation' }).click();
  await expect(feedback).toContainText('1');
  await expect(feedback).toHaveAccessibleDescription(/1 unread feedback thread/);
  await feedback.click();
  await inbox.getByRole('link', { name: /Directory feedback/i }).click();
  await expect(inbox.getByText('Confirmed after the update.', { exact: true })).toBeVisible();
});

test('keeps the unread count and hover background within the desktop sidebar', async ({ page }) => {
  await seedFeedbackInbox(page, 4);
  await page.setViewportSize({ width: 1280, height: 960 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/people');

  const sidebar = page.locator('#application-sidebar');
  const feedback = sidebar.getByRole('link', { name: 'Feedback', exact: true });
  const badge = feedback.locator('.sidebar-feedback-badge');

  await expect(badge).toHaveText('4');
  await expect(feedback).toHaveAccessibleDescription('4 unread feedback threads');

  async function expectBadgeInsideSidebar() {
    const rail = (await sidebar.boundingBox())!;
    const row = (await feedback.boundingBox())!;
    const counter = (await badge.boundingBox())!;

    expect(row.x).toBeGreaterThanOrEqual(rail.x);
    expect(row.x + row.width).toBeLessThanOrEqual(rail.x + rail.width);
    expect(counter.x).toBeGreaterThanOrEqual(row.x);
    expect(counter.x + counter.width).toBeLessThanOrEqual(row.x + row.width);
  }

  await expectBadgeInsideSidebar();
  await feedback.hover();
  await expectBadgeInsideSidebar();

  await page.getByRole('button', { name: 'Collapse application navigation' }).click();
  await expect(sidebar).toHaveCSS('width', '72px');
  await expectBadgeInsideSidebar();
  await feedback.hover();
  await expectBadgeInsideSidebar();
});

test('paginates desktop feedback into a drawer and preserves the inbox context across routes', async ({
  page
}) => {
  await seedFeedbackInbox(page);
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto('/feedback?status=open&source=attendance');

  const signedInAdministrator = page.locator('.sidebar').getByText('Ama Owusu', { exact: true });
  const inbox = page.locator('table.feedback-inbox');
  const pagination = page.getByRole('navigation', { name: 'Feedback pages' });

  await expect(signedInAdministrator).toHaveCount(1);
  await expect(inbox).toBeVisible();
  await expect(inbox.getByRole('row')).toHaveCount(11);
  await expect(pagination).toContainText('Page 1 of 2');

  const register = page.getByRole('region', { name: 'Feedback conversations' });
  const header = inbox.getByRole('columnheader', { name: 'Subject' });
  const footer = await pagination.boundingBox();

  await register.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await expect.poll(() => register.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect((await header.boundingBox())?.y).toBeCloseTo((await register.boundingBox())!.y, 0);
  expect((await pagination.boundingBox())?.y).toBe(footer?.y);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await pagination.getByRole('button', { name: 'Next page' }).click();
  await expect(pagination).toContainText('Page 2 of 2');
  await expect(inbox.getByRole('row')).toHaveCount(2);

  const frame = page.locator('.feedback-inbox-content .records-table-frame');
  const frameBounds = (await frame.boundingBox())!;
  const bodyBounds = (await register.boundingBox())!;
  const footerBounds = (await frame.locator('.records-table-pagination').boundingBox())!;
  const lastRowBounds = (await inbox.locator('tbody tr').last().boundingBox())!;

  expect(lastRowBounds.y + lastRowBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(bodyBounds.y + bodyBounds.height).toBeCloseTo(footerBounds.y, 0);
  expect(footerBounds.y + footerBounds.height).toBeCloseTo(
    frameBounds.y + frameBounds.height - 1,
    0
  );

  const threadRow = inbox.locator('.feedback-inbox-row', { hasText: 'Seed feedback 11' });
  const threadLink = threadRow.locator('a.feedback-row-link');
  const areaCell = threadRow.getByText('Attendance', { exact: true });

  await expect(threadRow).toHaveCount(1);
  await expect(threadLink).toHaveCount(1);
  await expect(areaCell).toHaveCount(1);
  await areaCell.scrollIntoViewIfNeeded();
  const area = await areaCell.boundingBox();

  if (!area) throw new Error('The feedback area cell is not on screen.');
  await page.mouse.click(area.x + area.width / 2, area.y + area.height / 2);

  const drawer = page.locator('dialog.feedback-thread-dialog[open]');

  await expect(drawer).toBeVisible();
  await expect.poll(() => drawer.evaluate((element) => element.matches(':modal'))).toBe(true);
  await expect(
    drawer.getByText('Seed message 11 keeps this thread interchangeable.')
  ).toBeVisible();
  await expect(inbox).toBeVisible();
  const drawerBox = await drawer.boundingBox();
  const contentBox = await page.locator('main').boundingBox();

  if (!drawerBox || !contentBox) throw new Error('The conversation and workspace must be visible.');
  expect(drawerBox.x).toBeGreaterThan(contentBox.x + contentBox.width / 3);
  expect(drawerBox.x + drawerBox.width).toBeCloseTo(contentBox.x + contentBox.width, 0);
  await expect(page).toHaveURL(/status=open/);
  await expect(page).toHaveURL(/source=attendance/);
  await expect(page).toHaveURL(/thread=seed-feedback-11/);

  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(pagination).toContainText('Page 2 of 2');
  await expect(threadLink).toBeFocused();
  await expect(page).toHaveURL(/status=open/);
  await expect(page).toHaveURL(/source=attendance/);

  await threadLink.press('Enter');
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(drawer).toHaveCount(0);
  await expect(pagination).toContainText('Page 2 of 2');

  await page.goForward();
  await expect(drawer).toBeVisible();
  await page.reload();
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Feedback conversation' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(drawer).toBeVisible();
  await expect.poll(() => drawer.evaluate((element) => element.matches(':modal'))).toBe(false);
  await expect(drawer.getByRole('button', { name: 'All feedback' })).toBeVisible();
  await expect(inbox).toBeHidden();
  await expect(drawer).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(drawer.locator('.feedback-thread')).toHaveCSS('padding-inline-start', '0px');

  const mobileDrawerBox = await drawer.boundingBox();
  const workspaceBox = await page.locator('.feedback-workspace').boundingBox();

  if (!mobileDrawerBox || !workspaceBox)
    throw new Error('The mobile conversation must be visible.');
  expect(mobileDrawerBox.x).toBeCloseTo(workspaceBox.x, 0);
  expect(mobileDrawerBox.width).toBeCloseTo(workspaceBox.width, 0);

  const reply = drawer.getByLabel('Reply', { exact: true });

  await reply.fill('A mobile reply draft survives a reload.');
  await expect(reply).toHaveCSS('outline-color', 'rgb(184, 99, 69)');
  await page.reload();
  await expect(page.getByLabel('Reply', { exact: true })).toHaveValue(
    'A mobile reply draft survives a reload.'
  );
});

test('steps through desktop conversations without replacing the inbox context', async ({
  page
}) => {
  await seedFeedbackInbox(page, 3);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/feedback?status=open&source=attendance');

  const inbox = page.locator('table.feedback-inbox');
  const firstThread = inbox.locator('.feedback-row-link').first();

  await firstThread.click();

  const drawer = page.locator('dialog.feedback-thread-dialog[open]');
  const previous = drawer.getByRole('button', { name: 'Previous conversation' });
  const next = drawer.getByRole('button', { name: 'Next conversation' });

  await expect(previous).toBeDisabled();
  await expect(next).toBeEnabled();
  await expect(page).toHaveURL(/thread=seed-feedback-01/);

  await next.click();
  await expect(page).toHaveURL(/thread=seed-feedback-02/);
  await expect(drawer.getByText('Seed feedback 02', { exact: true })).toBeVisible();

  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/thread=seed-feedback-03/);
  await expect(next).toBeDisabled();

  const reply = drawer.getByLabel('Reply', { exact: true });

  await reply.focus();
  await expect(reply).toHaveCSS('outline-style', 'solid');
  await expect(reply).toHaveCSS('outline-color', 'rgb(184, 99, 69)');
  await page.keyboard.press('ArrowLeft');
  await expect(page).toHaveURL(/thread=seed-feedback-03/);
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(page).toHaveURL(/thread=seed-feedback-02/);
  await drawer.getByRole('button', { name: 'Close feedback conversation' }).click();
  await expect(page.getByRole('link', { name: /Seed feedback 02/ })).toBeFocused();
});

test('finds the inbox page for direct threads and steps across page boundaries', async ({
  page
}) => {
  await seedFeedbackInbox(page);
  await page.clock.setFixedTime(new Date('2026-11-29T12:00:00Z'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/feedback?status=open&source=attendance&thread=seed-feedback-11');

  const drawer = page.getByRole('dialog', { name: 'Feedback conversation' });
  const previous = drawer.getByRole('button', { name: 'Previous conversation' });
  const next = drawer.getByRole('button', { name: 'Next conversation' });

  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
  await expect(page).toHaveURL(/page=2/);
  await previous.click();
  await expect(page).toHaveURL(/thread=seed-feedback-10/);
  await next.click();
  await expect(page).toHaveURL(/thread=seed-feedback-11/);
  await drawer.getByLabel('Reply', { exact: true }).fill('Reply sent from the second inbox page.');
  await drawer.getByRole('button', { name: 'Send reply' }).click();
  await expect(drawer.getByText('Reply sent from the second inbox page.')).toBeVisible();
  await expect(next).toBeEnabled();
  await expect(previous).toBeDisabled();
  await expect(page).toHaveURL((url) => !url.searchParams.has('page'));
});
