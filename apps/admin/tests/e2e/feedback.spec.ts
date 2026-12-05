import { expect, test, type Page } from '@playwright/test';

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

async function seedFeedbackInbox(page: Page, count = 201): Promise<void> {
  const details = Object.fromEntries(
    Array.from({ length: count }, (_, index) => {
      const number = String(index + 1).padStart(2, '0');
      const id = `seed-feedback-${number}`;
      const updatedAt = new Date(Date.UTC(2026, 10, 28) - index * 86400000).toISOString();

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

for (const viewport of [{ width: 1280, height: 720 }]) {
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

test('keeps the feedback inbox context while opening and reloading a conversation', async ({
  page
}) => {
  await seedFeedbackInbox(page);
  await page.setViewportSize({ width: 1440, height: 720 });
  await page.goto('/feedback?status=open&source=attendance');

  const inbox = page.locator('table.feedback-inbox');
  const register = page.getByRole('region', { name: 'Feedback conversations' });
  const threadLink = inbox.locator('.feedback-row-link', { hasText: 'Seed feedback 200' });

  await expect(inbox.getByRole('row')).toHaveCount(201);
  await threadLink.scrollIntoViewIfNeeded();
  await threadLink.click();

  const drawer = page.locator('dialog.feedback-thread-dialog[open]');

  await expect(drawer).toBeVisible();
  await expect.poll(() => drawer.evaluate((element) => element.matches(':modal'))).toBe(true);
  await expect(
    drawer.getByText('Seed message 200 keeps this thread interchangeable.')
  ).toBeVisible();
  await expect(inbox).toBeVisible();
  await expect(page).toHaveURL(/status=open/);
  await expect(page).toHaveURL(/thread=seed-feedback-200/);
  await expect.poll(() => register.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(threadLink).toBeFocused();
  await threadLink.press('Enter');
  await expect(drawer).toBeVisible();
  await page.goBack();
  await expect(drawer).toHaveCount(0);
  await page.goForward();
  await expect(drawer).toBeVisible();
  await page.reload();
  await expect(drawer).toBeVisible();

  const reply = drawer.getByLabel('Reply', { exact: true });

  await reply.fill('A reply draft survives a reload.');
  await page.reload();
  await expect(page.getByLabel('Reply', { exact: true })).toHaveValue(
    'A reply draft survives a reload.'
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
  await page.goto('/feedback?status=open&source=attendance&thread=seed-feedback-201');

  const drawer = page.getByRole('dialog', { name: 'Feedback conversation' });
  const previous = drawer.getByRole('button', { name: 'Previous conversation' });
  const next = drawer.getByRole('button', { name: 'Next conversation' });

  await expect(previous).toBeEnabled();
  await expect(next).toBeDisabled();
  await expect(page).toHaveURL(/page=2/);
  await previous.click();
  await expect(page).toHaveURL(/thread=seed-feedback-200/);
  await next.click();
  await expect(page).toHaveURL(/thread=seed-feedback-201/);
  await drawer.getByLabel('Reply', { exact: true }).fill('Reply sent from the second inbox page.');
  await drawer.getByRole('button', { name: 'Send reply' }).click();
  await expect(drawer.getByText('Reply sent from the second inbox page.')).toBeVisible();
  await expect(next).toBeEnabled();
  await expect(previous).toBeDisabled();
  await expect(page).toHaveURL((url) => !url.searchParams.has('page'));
});
