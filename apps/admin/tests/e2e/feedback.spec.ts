import { expect, test, type Locator, type Page } from '@playwright/test';

const sessionKey = 'eglise-prototype-session-v1';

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

async function createCase(dialog: Locator, subject: string, message: string) {
  await dialog.getByRole('button', { name: 'New feedback', exact: true }).click();
  await dialog.getByLabel('Subject').fill(subject);
  await dialog.getByLabel('Message').fill(message);
  await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
}

test('uses one mobile shortcut, keeps a contextual draft, and returns focus to its launcher', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/welfare');
  const header = page.locator('.mobile-topbar');
  const launcher = header.getByRole('button', { name: 'Feedback', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Feedback', exact: true });

  await expect(launcher).toBeVisible();
  expect((await launcher.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(header.getByRole('button', { name: 'Leave feedback' })).toHaveCount(0);
  await launcher.click();
  await dialog.getByRole('button', { name: 'New feedback' }).click();
  await dialog.getByLabel('Subject').fill('Suggestions for the welfare form');
  await dialog.getByLabel('Message').fill('The amount list could be easier to scan.');
  await page.keyboard.press('Escape');
  await expect(launcher).toBeFocused();
  const menu = page.getByRole('button', { name: 'Menu', exact: true });

  await menu.click();
  await page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('button', { name: 'Feedback', exact: true })
    .click();
  await dialog.getByRole('button', { name: 'New feedback' }).click();
  await expect(dialog.getByLabel('Subject')).toHaveValue('Suggestions for the welfare form');
  await expect(dialog.getByLabel('Message')).toHaveValue(
    'The amount list could be easier to scan.'
  );
  await page.screenshot({ path: 'test-results/feedback-compose-390.png' });
  await dialog.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: /Suggestions for the welfare form/ })
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Close feedback' }).click();
  await expect(menu).toBeFocused();
});

for (const width of [320, 960]) {
  test(`keeps the active form and URL when using Feedback from the drawer at ${width}px`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/welfare/new?from=pilot#entry');
    const name = page.getByLabel('Support name');

    await name.fill('Immediate food support');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Navigate' })
      .getByRole('button', { name: 'Feedback', exact: true })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Feedback', exact: true });

    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close feedback' }).click();
    await expect(page).toHaveURL(/\/welfare\/new\?from=pilot#entry$/);
    await expect(name).toHaveValue('Immediate food support');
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
  const feedback = sidebar.getByRole('button', { name: 'Feedback', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Feedback', exact: true });

  await feedback.click();
  await createCase(dialog, 'Directory feedback', 'Please clarify the membership filter.');
  await createCase(dialog, 'Mobile attendance', 'Please keep the check-in list on one screen.');
  await dialog.getByRole('button', { name: 'Close feedback' }).click();
  await expect(feedback).not.toContainText(/[1-9]/);

  await changeAdministrator(page, 'reader@eglise.test', 'Kojo Boateng');
  await expect(feedback).toContainText('2');
  await feedback.click();
  await dialog.getByRole('button', { name: /Directory feedback/i }).click();
  await expect(
    dialog.getByText('Please clarify the membership filter.', { exact: true })
  ).toBeVisible();
  await dialog.getByLabel('Reply', { exact: true }).fill('I agree. The filter is hard to find.');
  await dialog.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(
    dialog.getByText('I agree. The filter is hard to find.', { exact: true })
  ).toBeVisible();
  await dialog.getByLabel('Reply', { exact: true }).fill('The same happens on the People summary.');
  await dialog.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(
    dialog.getByText('The same happens on the People summary.', { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-thread-1440.png' });
  await dialog.getByRole('button', { name: 'Close feedback' }).click();
  await expect(feedback).toContainText('1');

  await changeAdministrator(page, 'admin@eglise.test', 'Ama Owusu');
  await expect(feedback).toContainText('1');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  const drawerEntry = page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('button', { name: 'Feedback', exact: true });

  await expect(drawerEntry).toContainText('1');
  await drawerEntry.click();
  await dialog.getByRole('button', { name: /Directory feedback/i }).click();
  await expect(
    dialog.getByText('I agree. The filter is hard to find.', { exact: true })
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/feedback-thread-390.png' });
  await dialog.getByRole('button', { name: 'Mark resolved' }).click();
  await dialog.getByRole('button', { name: 'Confirm resolved' }).click();
  await expect(dialog.getByText('Resolved', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Close feedback' }).click();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(drawerEntry).not.toContainText(/[1-9]/);

  await page.setViewportSize({ width: 1440, height: 960 });
  await changeAdministrator(page, 'reader@eglise.test', 'Kojo Boateng');
  await feedback.click();
  await dialog.getByRole('button', { name: /Directory feedback/i }).click();
  await dialog.getByLabel('Reply', { exact: true }).fill('Confirmed after the update.');
  await dialog.getByRole('button', { name: 'Send reply', exact: true }).click();
  await expect(dialog.getByText('Confirmed after the update.', { exact: true })).toBeVisible();

  await changeAdministrator(page, 'admin@eglise.test', 'Ama Owusu');
  await page.getByRole('button', { name: 'Collapse application navigation' }).click();
  await expect(feedback).toContainText('1');
  await expect(feedback).toHaveAccessibleDescription(/1 unread feedback thread/);
  await feedback.click();
  await dialog.getByRole('button', { name: /Directory feedback/i }).click();
  await expect(dialog.getByText('Confirmed after the update.', { exact: true })).toBeVisible();
});
