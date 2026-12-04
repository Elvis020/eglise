import { expect, test, type Page } from '@playwright/test';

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

test('records study material alongside the class register', async ({ page }) => {
  await page.goto('/bible-study');

  await expect(page.getByRole('link', { name: 'Bible Study' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(page.getByRole('link', { name: 'Create class' }).first()).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'No study material has been recorded' })
  ).toBeVisible();

  await page.getByRole('link', { name: 'Add material' }).first().click();
  await page.getByLabel('Material title').fill('Hope in difficult seasons');
  await page.getByLabel('Sermon or source reference').fill('Sunday sermon — Pastor Ama');
  await page.getByRole('button', { name: 'Add material' }).click();

  await expect(page).toHaveURL(/\/bible-study$/);
  await expect(page.getByRole('row', { name: /Hope in difficult seasons/ })).toContainText(
    'Study outline'
  );
});

async function createClass(page: Page, name: string, level: number, start: string) {
  await page.getByRole('link', { name: 'Create class' }).first().click();
  await page.getByLabel('Class name').fill(name);
  await page.getByRole('combobox', { name: 'Study level' }).click();
  await page.getByRole('option', { name: `Level ${level}`, exact: true }).click();
  await page.getByLabel('Start date', { exact: true }).fill(start);
  await page.getByRole('spinbutton', { name: 'Duration', exact: true }).fill('1');
  await page.getByRole('combobox', { name: /duration unit/i }).click();
  await page.getByRole('option', { name: 'Calendar months' }).click();
  await page.getByRole('button', { name: 'Create class' }).click();
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
}

test('selects multiple people without shifting the form and reuses the directory for new people', async ({
  page
}) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/bible-study');
  await createClass(page, 'Foundations', 1, '01/03/2025');
  await page.getByRole('link', { name: 'Foundations', exact: true }).click();
  const picker = page.getByRole('button', { name: /Add people/i });
  const search = page.getByLabel('Find people to enroll');
  const remark = page.getByLabel(/Enrollment remark/);
  const originalTop = await remark.evaluate((field) => field.getBoundingClientRect().top + scrollY);

  await picker.click();
  const overlay = page.locator('.study-people-menu');
  const results = overlay.locator('.study-people-results');

  await expect(overlay).toHaveCSS('position', 'fixed');
  await expect(results).toHaveCSS('scrollbar-color', /rgb\(184, 99, 69\)/);
  await expect
    .poll(() => results.evaluate((list) => list.scrollHeight > list.clientHeight))
    .toBe(true);
  const firstResult = results.locator('label').first();

  await expect(firstResult.locator('strong')).toHaveCSS('text-overflow', 'ellipsis');
  await expect(firstResult.locator('strong')).toHaveCSS('white-space', 'nowrap');
  await search.fill('Kojo Boateng');
  await page.getByRole('checkbox', { name: /Kojo Boateng/ }).check();
  await search.fill('Adwoa Nyarko');
  await page.getByRole('checkbox', { name: /Adwoa Nyarko/ }).check();
  await expect(picker).toContainText('2');
  expect(await remark.evaluate((field) => field.getBoundingClientRect().top + scrollY)).toBeCloseTo(
    originalTop,
    0
  );
  await search.press('Escape');
  await expect(search).toBeHidden();
  await expect(picker).toBeFocused();
  await remark.fill('Joined during the second week.');
  await page.getByRole('button', { name: 'Enroll 2 people', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Enrolled 2 people.' })).toBeVisible();
  const existing = page.getByRole('row').filter({ hasText: 'Kojo Boateng' });

  await expect(existing).toContainText('Joined during the second week.');
  await expect(page.getByRole('row').filter({ hasText: 'Adwoa Nyarko' })).toContainText(
    'Joined during the second week.'
  );
  await picker.click();
  await search.fill('Kojo Boateng');
  await expect(page.getByRole('checkbox', { name: /Kojo Boateng/ })).toHaveCount(0);
  await search.press('Escape');
  await expect(picker).toBeFocused();
  await page.getByRole('button', { name: 'Add new person', exact: true }).click();
  await page.getByLabel('Full name').fill('Nora Pilot');
  await page.getByLabel('Phone number').fill('024 555 0303');
  await page.getByRole('button', { name: 'Save person', exact: true }).click();
  await expect(picker).toContainText('1');
  await page.getByRole('button', { name: 'Enroll person', exact: true }).click();
  const added = page.getByRole('row').filter({ hasText: 'Nora Pilot' });

  await expect(added).toBeVisible();
  await added.getByRole('button', { name: 'Edit stage remark for Nora Pilot' }).click();
  const learnerDialog = page.getByRole('dialog', { name: 'Edit stage remark' });

  await expect(learnerDialog.getByLabel(/Decision remark/)).toHaveCount(0);
  await expect(learnerDialog.getByLabel(/Stage remark/)).toBeFocused();
  await learnerDialog.getByLabel(/Stage remark/).fill('First discussion completed.');
  await learnerDialog.getByRole('button', { name: 'Save stage remark' }).click();
  await expect(added).toContainText('First discussion completed.');
  await expect(existing).toContainText('Joined during the second week.');

  await page.getByRole('button', { name: 'Edit class details' }).click();
  await expect(page.getByRole('combobox', { name: 'Study level' })).toBeDisabled();
  await page.getByLabel('Class remark', { exact: false }).fill('The class meets on Tuesdays.');
  await page.getByRole('button', { name: 'Save class details' }).click();
  await expect(page.getByText('The class meets on Tuesdays.', { exact: true })).toBeVisible();

  await page
    .locator('#application-sidebar')
    .getByRole('link', { name: 'People and Membership', exact: true })
    .click();
  await page.getByLabel('Search people').fill('Nora Pilot');
  await expect(page.getByRole('link', { name: 'Open Nora Pilot' })).toBeVisible();
});

test('keeps the Bible Study register within a narrow desktop viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/bible-study');

  await expect(
    page.getByRole('heading', { name: 'Bible Study classes and materials' })
  ).toBeVisible();
  const layout = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth
  }));

  expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth);
});

test('aligns the class duration controls with the other inputs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/bible-study/classes/new');

  const name = page.getByLabel('Class name', { exact: true });
  const level = page.getByRole('combobox', { name: 'Study level', exact: true });
  const start = page.getByLabel('Start date', { exact: true });
  const duration = page.getByRole('spinbutton', { name: 'Duration', exact: true });
  const stepper = page.locator('.duration-stepper');
  const unit = page.getByRole('combobox', { name: 'Duration unit', exact: true });

  await duration.fill('1');
  const decrease = page.getByRole('button', { name: 'Decrease duration' });

  await expect(decrease).toBeDisabled();
  await page.getByRole('button', { name: 'Increase duration' }).click();
  await expect(duration).toHaveValue('2');
  await decrease.click();
  await expect(duration).toHaveValue('1');
  await duration.fill('8');
  await expect(duration).toHaveValue('8');

  await unit.click();
  await page.getByRole('option', { name: 'Calendar months' }).click();

  for (const width of [1280, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    const startBounds = (await start.boundingBox())!;
    const durationBounds = (await stepper.boundingBox())!;
    const unitBounds = (await unit.boundingBox())!;

    for (const control of [name, level, stepper, unit]) {
      expect((await control.boundingBox())!.height).toBeCloseTo(startBounds.height, 0);
    }
    expect(unitBounds.y).toBeCloseTo(durationBounds.y, 0);

    if (width === 1280) {
      expect(durationBounds.y).toBeCloseTo(startBounds.y, 0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  }
});

test('reviews late joiners on the class end date and graduates only at level three', async ({
  page
}) => {
  await page.clock.setFixedTime(new Date('2025-02-25T12:00:00Z'));
  await page.goto('/bible-study');
  await createClass(page, 'Foundations', 1, '01/02/2025');
  await createClass(page, 'Practice', 2, '01/03/2025');
  await createClass(page, 'Completion', 3, '01/04/2025');

  async function openClass(name: string) {
    await page.getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  }

  async function reopenRegister() {
    await page
      .getByRole('navigation', { name: /breadcrumb/i })
      .getByRole('link', { name: 'Bible Study' })
      .click();
    await expect(page).toHaveURL(/\/bible-study$/);
  }

  const row = page.getByRole('row').filter({ hasText: 'Kojo Boateng' });

  await openClass('Foundations');
  await page.getByRole('button', { name: /Add people/i }).click();
  const search = page.getByLabel('Find people to enroll');

  await search.fill('Kojo');
  await page.getByRole('checkbox', { name: /Kojo Boateng/ }).check();
  await search.press('Escape');
  await page.getByRole('button', { name: 'Enroll person', exact: true }).click();
  await expect(row).toBeVisible();
  await expect(page.getByText(/Reviews open on/)).toBeVisible();
  await row.getByRole('button', { name: 'Review Kojo Boateng' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /promote/i })).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button', { name: 'Close learner record' }).click();

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-03-01T12:00:00Z'));
  await openClass('Foundations');
  await expect(page.getByText('Reviews are due now.')).toBeVisible();
  await row.getByRole('button', { name: 'Review Kojo Boateng' }).click();
  const dialog = page.getByRole('dialog');

  await expect(dialog.getByRole('button', { name: /promote/i })).toBeDisabled();
  await dialog.getByLabel(/Decision remark/).fill('Ready for another discussion.');
  await dialog.getByRole('button', { name: /keep/i }).click();
  await expect(dialog).toContainText('Ready for another discussion.');
  await dialog.getByRole('combobox', { name: 'Next-level class' }).click();
  await page.getByRole('option', { name: /Practice/ }).click();
  await dialog.getByRole('button', { name: /promote/i }).click();
  await expect(dialog.getByRole('link', { name: 'Moved to Practice, Level 2' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close learner record' }).click();
  await expect(row).toContainText(/promoted/i);

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-04-01T12:00:00Z'));
  await openClass('Practice');
  await row.getByRole('button', { name: 'Review Kojo Boateng' }).click();
  await expect(page.getByRole('dialog')).toContainText('Moved from Foundations, Level 1.');
  await page.getByRole('dialog').getByRole('combobox', { name: 'Next-level class' }).click();
  await page.getByRole('option', { name: /Completion/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /promote/i })
    .click();
  await page.getByRole('dialog').getByRole('button', { name: 'Close learner record' }).click();
  await expect(row).toContainText(/promoted/i);

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-05-01T12:00:00Z'));
  await openClass('Completion');
  await row.getByRole('button', { name: 'Review Kojo Boateng' }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: /promote/i })).toHaveCount(0);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Graduate learner', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText('Graduated from Bible Study');
  await page.getByRole('dialog').getByRole('button', { name: 'Close learner record' }).click();
  await expect(row).toContainText(/graduated/i);

  await page.getByRole('link', { name: 'People and Membership', exact: true }).click();
  await page.getByLabel('Search people').fill('Kojo Boateng');
  await page.getByRole('link', { name: 'Open Kojo Boateng', exact: true }).click();
  const roadmap = page.getByRole('region', { name: 'Relationship roadmap' });

  await expect(page.getByText('Bible Study completed', { exact: true })).toBeVisible();
  await expect(roadmap.getByText('1 May 2025', { exact: true })).toBeVisible();
});
