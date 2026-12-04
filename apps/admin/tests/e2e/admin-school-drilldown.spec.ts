import { expect, test } from '@playwright/test';

const programmes = [
  { slug: 'healing', cohort: 'Cohort 2026-Q4', name: 'Kwesi Boateng', count: 5 },
  { slug: 'marriage-counseling', cohort: 'Couples 2026-Q4', name: 'Ama Owusu', count: 6 }
];

for (const programme of programmes) {
  test(`Admin can review ${programme.slug} from overview to individual progress and back`, async ({
    page
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'eglise-prototype-session-v1',
        JSON.stringify({
          version: 1,
          signedIn: true,
          churchName: 'Test church',
          administrator: { email: 'admin@example.test', name: 'Test admin' }
        })
      );
      sessionStorage.setItem('eglise-v2-active-role', 'admin');
    });
    await page.clock.setFixedTime(new Date('2026-12-13T14:00:00Z'));
    const overview = `/home-v2/schools/${programme.slug}?period=year&date=2026-12-13`;

    await page.goto(overview);
    await page.getByRole('link', { name: programme.cohort, exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Facilitator workload' })).toBeVisible();
    const cohortUrl = page.url();

    await page.getByRole('link', { name: `View ${programme.count} participants` }).click();

    const register = page.locator('table.school-table');

    await expect(register.locator('tbody tr')).toHaveCount(programme.count);
    const registerUrl = page.url();

    await register.getByRole('link', { name: new RegExp(programme.name) }).click();
    await expect(page.getByRole('complementary', { name: 'School enrollment' })).toContainText(
      programme.cohort
    );
    await expect(page.getByRole('combobox', { name: 'Progress status' })).toHaveCount(0);
    await expect(
      page.getByRole('heading', { name: /pastoral notes|counseling notes/i })
    ).toHaveCount(0);
    await page.reload();
    const back = page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link');

    await back.click();
    await expect(page).toHaveURL(registerUrl);
    await back.click();
    await expect(page).toHaveURL(cohortUrl);
    await back.click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === overview);

    await page.goto(`/home-v2/schools/${programme.slug}/new`);
    await expect(
      page.getByRole('heading', { name: 'Restricted to School facilitator' })
    ).toBeVisible();
  });
}
