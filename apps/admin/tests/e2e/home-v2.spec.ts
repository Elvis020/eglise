import { expect, test } from '@playwright/test';

test('opens the role workspace from an installed launch and a saved People URL', async ({
  page,
  request
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'admin@example.test', name: 'Admin' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
  });
  const manifest = await (await request.get('/manifest.webmanifest')).json();

  expect(manifest.id).toBe('/people');
  expect(manifest.start_url).toBe('/');
  await page.goto(manifest.start_url);
  await expect(page).toHaveURL(/\/people$/);
  await page.goto('/people?source=bookmark#main-content');
  await expect(page).toHaveURL(/\/people\?source=bookmark#main-content$/);
  await expect(page.getByRole('button', { name: 'Switch role, currently Admin' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Switch role, currently Admin' })).toBeVisible();
  await page.goto('/people?view=classic&source=bookmark#main-content');
  await expect(page).toHaveURL(/\/people\?source=bookmark#main-content$/);
  await expect(page.getByRole('heading', { name: 'People directory' })).toBeVisible();
});

test('supports role switching, footer controls, role-scoped feedback, on canonical workspace routes', async ({
  page
}) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@church.org');
  await page.getByRole('textbox', { name: 'Password' }).fill('prototype-password');
  await page.getByRole('button', { name: 'Sign in to workspace' }).click();

  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole('heading', { name: 'People directory' })).toBeVisible();
  await expect(page.getByLabel('Search people')).toBeVisible();
  await expect(page.locator('[data-summary="directory"]')).toContainText('Total Members');
  await expect(page.locator('[data-summary="members"]')).toContainText('Members');
  await expect(page.locator('[data-summary="visitors"]')).toContainText('Visitors');
  await expect(page.locator('[data-summary="first-timers"]')).toContainText('First-timers');

  const sidebar = page.locator('#application-sidebar');
  const footer = sidebar.locator('.v2-sidebar-footer');

  // Redesigned footer shows active role name, role switcher, and direct Log out button
  await expect(footer.locator('.v2-footer-role')).toHaveText('Admin');
  await expect(footer.getByRole('button', { name: /Switch role, currently Admin/ })).toBeVisible();
  await expect(footer.getByRole('button', { name: 'Log out' })).toBeVisible();

  // Default Admin role shows People, Finance, Schools, Communication & resources, and Workspace (Feedback only)
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'People' })).toBeVisible();
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Finance' })).toBeVisible();
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Schools' })).toBeVisible();
  await expect(
    sidebar.locator('.navigation-group-label', { hasText: 'Communication & resources' })
  ).toBeVisible();
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Workspace' })).toBeVisible();
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Reports' })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'Church settings' })).toHaveCount(0);
  await expect(sidebar.getByRole('link', { name: 'Feedback' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Tithe' })).toHaveCount(0);
  await expect(sidebar.locator('.nav-future', { hasText: 'Tithe' })).toHaveAttribute(
    'aria-disabled',
    'true'
  );

  // Admin sees Attendance (same as Facilitator)
  await sidebar.getByRole('link', { name: 'Attendance' }).click();
  await expect(page).toHaveURL(/\/attendance$/);
  await expect(page.getByRole('heading', { name: 'Attendance', exact: true })).toBeVisible();

  // Admin can record and edit offerings
  await sidebar.getByRole('link', { name: 'Offering', exact: true }).click();
  await expect(page).toHaveURL(/\/finance\/offering$/);
  await expect(page.getByRole('heading', { name: 'Offering', exact: true })).toBeVisible();
  await expect(page.getByLabel('Search offerings')).toHaveCount(0);
  await page.getByRole('link', { name: 'Record offering' }).first().click();
  await expect(page).toHaveURL(/\/finance\/offering\/new$/);
  await page.getByRole('textbox', { name: 'Service name' }).fill('Prophetic Night');
  await page.getByLabel('Amount (GHS)').fill('500');
  await page.getByRole('button', { name: 'Save offering' }).click();
  await expect(page).toHaveURL(/\/finance\/offering$/);
  await expect(page.getByText('Prophetic Night').first()).toBeVisible();
  await page
    .getByRole('link', { name: /Edit Prophetic Night/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/finance\/offering\/.*\/edit$/);
  await page.getByLabel('Amount (GHS)').fill('650');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page).toHaveURL(/\/finance\/offering$/);
  await expect(page.getByText('650.00').first()).toBeVisible();

  // Admin can review welfare collections.
  await sidebar.getByRole('link', { name: 'Welfare', exact: true }).click();
  await expect(page).toHaveURL(/\/finance\/welfare$/);
  await expect(page.getByRole('heading', { name: 'Welfare', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Service collections' })).toBeVisible();

  // Switch to Owner via footer switcher: Reports at top, Settings + Feedback under Workspace
  await footer.getByRole('button', { name: /Switch role, currently Admin/ }).click();
  await footer.getByRole('option', { name: /Owner/ }).click();
  await expect(page).toHaveURL(/\/reports\/sunday$/);
  await expect(footer.locator('.v2-footer-role')).toHaveText('Owner');
  await expect(page.getByRole('heading', { name: 'Sunday service', exact: true })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Membership', exact: true }).click();
  await expect(page).toHaveURL(/\/people$/);
  await expect(page.getByRole('heading', { name: 'People directory' })).toBeVisible();
  await sidebar.getByRole('link', { name: 'Sunday service', exact: true }).click();
  await expect(page).toHaveURL(/\/reports\/sunday$/);
  await expect(sidebar.getByRole('link', { name: 'Tithe', exact: true })).toHaveCount(0);
  await expect(sidebar.locator('.nav-future', { hasText: 'Tithe' })).toHaveAttribute(
    'aria-disabled',
    'true'
  );
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Reports' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Church settings' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Feedback' })).toBeVisible();

  // The owner dashboard rollout preserves the existing feedback areas.
  await sidebar.getByRole('link', { name: 'Feedback' }).click();
  await expect(page).toHaveURL(/\/feedback/);
  await page.getByRole('button', { name: 'New feedback' }).click();
  await expect(page).toHaveURL(/\/feedback\?.*compose=1/);
  await expect(page.getByRole('textbox', { name: 'Role', exact: true })).toHaveValue('Owner');
  await page.getByRole('combobox', { name: 'Area' }).click();
  await expect(page.getByRole('option', { name: 'Sunday service' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Feedback' })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Tithe' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Switch to Facilitator and check the attendance workflow.
  await footer.getByRole('button', { name: /Switch role, currently Owner/ }).click();
  await footer.getByRole('option', { name: /^Facilitator\b/ }).click();
  await expect(page).toHaveURL(/\/attendance$/);
  await expect(footer.locator('.v2-footer-role')).toHaveText('Facilitator');
  await expect(page.getByRole('heading', { name: 'Attendance', exact: true })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Attendance' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Membership', exact: true })).toHaveCount(0);
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Finance' })).toHaveCount(0);
  await expect(sidebar.locator('.navigation-group-label', { hasText: 'Workspace' })).toBeVisible();

  // Facilitator can add a new location, step through attendee names, and enter Word Digest sessions
  await page.getByRole('link', { name: 'Record attendance' }).first().click();
  await expect(page).toHaveURL(/\/attendance\/new$/);
  await page.getByLabel('Add new location').fill('Tema Branch');
  await page.getByRole('button', { name: 'Add location' }).click();
  await page.getByLabel('Attendance count').fill('80');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Attendee names' })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.locator('#wd-fac-first-timers').fill('Ama');
  await page.locator('#wd-num-first-timers').fill('23');
  await page.getByRole('button', { name: 'Save attendance' }).click();
  await expect(page).toHaveURL(/\/attendance$/);
  await expect(page.getByText('Tema Branch').first()).toBeVisible();

  // Facilitators can send feedback for their attendance and resource workflows.
  await sidebar.getByRole('link', { name: 'Feedback' }).click();
  await page.getByRole('button', { name: 'New feedback' }).click();
  await expect(page).toHaveURL(/\/feedback\?.*compose=1/);
  await expect(page.getByRole('textbox', { name: 'Role', exact: true })).toHaveValue('Facilitator');
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)
  ).toBe(true);
  await page.getByRole('combobox', { name: 'Area' }).click();
  await expect(page.getByRole('option', { name: 'Attendance' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Feedback' })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'General' })).toHaveCount(0);
  await expect(page.getByRole('option', { name: 'Membership' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByLabel('Subject').fill('Facilitator roster note');
  await page.getByLabel('Message').fill('Please add a quick count summary per class.');
  await page.getByRole('button', { name: 'Send feedback', exact: true }).click();
  await expect(page.getByRole('link', { name: /Facilitator roster note/ })).toBeVisible();
  const tableBox = await page.locator('.feedback-inbox-content .records-table-frame').boundingBox();

  expect(tableBox?.height ?? 0).toBeGreaterThan(0);

  // Switch to School facilitator: can view Healing & Deliverance, open full participant page, and enroll; cannot see Facilitator feedback
  await footer.getByRole('button', { name: /Switch role, currently Facilitator/ }).click();
  await footer.getByRole('option', { name: /School facilitator/ }).click();
  await expect(page).toHaveURL(/\/schools\/healing$/);
  await expect(footer.locator('.v2-footer-role')).toHaveText('School facilitator');
  await expect(page.getByRole('link', { name: 'Kwesi Boateng' })).toBeVisible();
  await page.getByRole('link', { name: 'Kwesi Boateng' }).click();
  await expect(page).toHaveURL(/\/schools\/healing\/participants\/school-hd-1$/);
  await expect(page.getByRole('heading', { name: 'Kwesi Boateng' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Journey map & relation' })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'Healing & Deliverance' })
    .click();
  await expect(page).toHaveURL(/\/schools\/healing$/);
  await sidebar.getByRole('link', { name: 'Feedback' }).click();
  await expect(page.getByRole('heading', { name: 'No feedback yet.' })).toBeVisible();
  await page.getByRole('button', { name: 'New feedback' }).click();
  await page.getByRole('combobox', { name: 'Area' }).click();
  await expect(page.getByRole('option', { name: 'Healing & Deliverance' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Marriage Counseling' })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Feedback' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Switch back to Admin: review school cohorts and feedback across all roles
  await footer.getByRole('button', { name: /Switch role, currently School facilitator/ }).click();
  await footer.getByRole('option', { name: /^Admin$/ }).click();
  await expect(page).toHaveURL(/\/people$/);
  await sidebar.getByRole('link', { name: 'Healing & Deliverance' }).click();
  await expect(page).toHaveURL(/\/schools\/healing$/);
  await expect(page.getByRole('heading', { name: 'Cohorts' })).toBeVisible();
  await expect(page.getByText('Kwesi Boateng')).toHaveCount(0);
  await sidebar.getByRole('link', { name: 'Feedback' }).click();
  await expect(page.getByRole('link', { name: /Facilitator roster note/ })).toBeVisible();
  await expect(
    page.locator('.feedback-inbox').locator('.feedback-role-tag', { hasText: 'Facilitator' })
  ).toBeVisible();
  await page
    .getByRole('group', { name: 'Filter by role' })
    .getByRole('button', { name: 'Owner' })
    .click();
  await expect(page.getByRole('heading', { name: 'No feedback yet.' })).toBeVisible();
  await page
    .getByRole('group', { name: 'Filter by role' })
    .getByRole('button', { name: 'All roles' })
    .click();
  await expect(page.getByRole('link', { name: /Facilitator roster note/ })).toBeVisible();

  // Footer Log out signs out cleanly
  await footer.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('retired workspace URLs return 404 instead of rendering a classic view', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'admin@example.test', name: 'Admin' },
        churchName: 'Eglise',
        signedIn: true,
        version: 1
      })
    );
  });

  for (const path of ['/home-v2', '/home-v2/attendance', '/welfare', '/people/ama-owusu/edit']) {
    const response = await page.goto(path);

    expect(response?.status(), path).toBe(404);
    await expect(
      page.getByRole('heading', { name: "This page isn't part of the workspace." })
    ).toBeVisible();
  }
});
