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

test('keeps a contextual mobile draft, then returns focus after sending feedback', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/welfare');

  await page
    .getByRole('navigation', { name: 'Mobile quick navigation' })
    .getByRole('button', { name: 'Menu', exact: true })
    .click();
  const navigation = page.getByRole('dialog', { name: 'Navigate' });

  await navigation.getByRole('button', { name: 'Leave feedback' }).click();

  const workspace = page.getByRole('dialog', { name: 'Feedback' });

  await expect(workspace).toBeVisible();
  await expect(workspace.getByText('Feedback about Welfare')).toBeVisible();
  await workspace.getByLabel('Subject').fill('Phone layout needs a little more space');
  await workspace
    .getByLabel('Message')
    .fill('The amount list is difficult to scan on a narrow screen.');
  const sendFeedback = workspace.getByRole('button', { name: 'Send feedback', exact: true });
  const sendBounds = await sendFeedback.boundingBox();

  expect(sendBounds!.y + sendBounds!.height).toBeLessThanOrEqual(844);
  await page.screenshot({ path: 'test-results/feedback-compose-390.png' });
  await page.keyboard.press('Escape');
  await expect(workspace).toBeHidden();

  const navigationToggle = page
    .getByRole('navigation', { name: 'Mobile quick navigation' })
    .getByRole('button', { name: 'Menu', exact: true });

  await expect(navigationToggle).toBeFocused();
  await navigationToggle.click();
  await page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('button', { name: 'Leave feedback' })
    .click();
  await expect(workspace.getByLabel('Subject')).toHaveValue(
    'Phone layout needs a little more space'
  );
  await expect(workspace.getByLabel('Message')).toHaveValue(
    'The amount list is difficult to scan on a narrow screen.'
  );
  await sendFeedback.click();
  await expect(workspace).toBeHidden();
  await expect(navigationToggle).toBeFocused();
});

for (const width of [320, 960]) {
  test(`preserves the dirty welfare task and route behind feedback at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/welfare/new?from=pilot#entry');

    const supportName = page.getByLabel('Support name');

    await supportName.fill('Immediate food support');
    await page
      .getByRole('navigation', { name: 'Mobile quick navigation' })
      .getByRole('button', { name: 'Menu', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Navigate' })
      .getByRole('button', { name: 'Leave feedback' })
      .click();

    const workspace = page.getByRole('dialog', { name: 'Feedback' });

    await expect(workspace).toBeVisible();
    await workspace.getByRole('button', { name: 'Close feedback' }).click();
    await expect(workspace).toBeHidden();
    await expect(page).toHaveURL(/\/welfare\/new\?from=pilot#entry$/);
    await expect(supportName).toHaveValue('Immediate food support');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width
    );

    if (width === 320) await page.screenshot({ path: 'test-results/feedback-task-320.png' });
  });
}

test('supports inbox reply, resolution and status navigation on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('/people');

  await page.getByRole('button', { name: 'Leave feedback' }).click();
  const workspace = page.getByRole('dialog', { name: 'Feedback' });

  await workspace.getByLabel('Subject').fill('Directory feedback');
  await workspace
    .getByLabel('Message')
    .fill('The people directory needs a clearer filter explanation.');
  await workspace.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await expect(workspace).toBeHidden();

  await page.getByRole('button', { name: 'Feedback inbox' }).click();
  await expect(workspace).toBeVisible();
  await workspace.getByRole('button', { name: 'Directory feedback' }).click();
  await expect(workspace.getByRole('heading', { name: 'Directory feedback' })).toBeVisible();
  await workspace.getByLabel('Reply').fill('Thanks — we will make that guidance easier to find.');
  await workspace.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(
    workspace.getByText('Thanks — we will make that guidance easier to find.')
  ).toBeVisible();
  await workspace.getByRole('button', { name: 'Mark resolved' }).click();
  await workspace.getByRole('button', { name: 'Confirm resolved' }).click();
  await expect(workspace.getByText('Resolved', { exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-thread-1440.png' });

  await workspace.getByRole('button', { name: 'All feedback' }).click();
  await workspace.getByRole('button', { name: 'All', exact: true }).click();
  await expect(workspace.getByRole('button', { name: 'Directory feedback' })).toBeVisible();

  await workspace.getByRole('button', { name: 'New feedback' }).click();
  await workspace.getByLabel('Subject').fill('Inbox feedback');
  await workspace.getByLabel('Message').fill('This was composed from the shared inbox.');
  await workspace.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await expect(workspace.getByRole('button', { name: 'Inbox feedback' })).toBeVisible();
});
