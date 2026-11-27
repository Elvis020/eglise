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

test('uses the same directory when enrolling an existing person and adding someone from class', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bible-study');
  await createClass(page, 'Foundations', 1, '01/03/2025');
  await page.getByRole('link', { name: 'Foundations', exact: true }).click();
  await page.getByLabel('Find a person to enrol').fill('Kojo Boateng');
  await page.getByRole('button', { name: /Kojo Boateng/ }).click();
  await page.getByLabel(/Enrolment remark/).fill('Joined during the second week.');
  await page.getByRole('button', { name: 'Enrol person', exact: true }).click();
  const existing = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Kojo Boateng' }) });

  await expect(existing).toContainText('Joined during the second week.');
  await page.getByRole('button', { name: 'Add person', exact: true }).click();
  await page.getByLabel('Full name').fill('Nora Pilot');
  await page.getByLabel('Phone number').fill('024 555 0303');
  await page.getByRole('button', { name: 'Save person', exact: true }).click();
  await page.getByRole('button', { name: 'Enrol person', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nora Pilot' })).toBeVisible();

  const added = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Nora Pilot' }) });

  await existing.getByLabel(/Decision remark/).fill('Discuss the final exercise with Kojo.');
  await expect(added.getByLabel(/Decision remark/)).toHaveValue('');
  await added.getByRole('button', { name: 'Edit stage remark' }).click();
  await added.getByLabel(/Stage remark/).fill('First discussion completed.');
  await added.getByRole('button', { name: 'Save stage remark' }).click();
  await expect(added).toContainText('First discussion completed.');
  await expect(existing).toContainText('Joined during the second week.');

  await page.getByRole('button', { name: 'Edit class details' }).click();
  await expect(page.getByRole('combobox', { name: 'Study level' })).toBeDisabled();
  await page.getByLabel('Class remark', { exact: false }).fill('The class meets on Tuesdays.');
  await page.getByRole('button', { name: 'Save class details' }).click();
  await expect(page.getByText('The class meets on Tuesdays.', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'People & Membership' }).click();
  await page.getByLabel('Search people').fill('Nora Pilot');
  await expect(page.getByRole('link', { name: 'Open Nora Pilot' })).toBeVisible();
});

test('keeps the Bible Study register within a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/bible-study');

  const layout = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth
  }));

  expect(layout.documentWidth).toBe(layout.viewportWidth);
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

  const row = page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: 'Kojo Boateng' }) });

  await openClass('Foundations');
  await page.getByLabel('Find a person to enrol').fill('Kojo');
  await page.getByRole('button', { name: /Kojo Boateng/ }).click();
  await page.getByRole('button', { name: 'Enrol person', exact: true }).click();
  await expect(row).toBeVisible();
  await expect(row.getByRole('button', { name: /promote/i })).toHaveCount(0);

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-03-01T12:00:00Z'));
  await openClass('Foundations');
  await row.getByLabel(/Decision remark/).fill('Ready for another discussion.');
  await row.getByRole('button', { name: /keep/i }).click();
  await row.getByText('Stage history').click();
  await expect(row).toContainText('Ready for another discussion.');
  await row.getByRole('combobox', { name: 'Next-level class' }).click();
  await page.getByRole('option', { name: /Practice/ }).click();
  await row.getByRole('button', { name: /promote/i }).click();
  await expect(row).toContainText(/promoted/i);

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-04-01T12:00:00Z'));
  await openClass('Practice');
  await row.getByRole('combobox', { name: 'Next-level class' }).click();
  await page.getByRole('option', { name: /Completion/ }).click();
  await row.getByRole('button', { name: /promote/i }).click();
  await expect(row).toContainText(/promoted/i);

  await reopenRegister();
  await page.clock.setFixedTime(new Date('2025-05-01T12:00:00Z'));
  await openClass('Completion');
  await expect(row.getByRole('button', { name: /promote/i })).toHaveCount(0);
  await row.getByRole('button', { name: 'Graduate', exact: true }).click();
  await expect(row).toContainText(/graduated/i);
});
