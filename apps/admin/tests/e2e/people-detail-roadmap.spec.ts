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

test('consolidates relationship milestones on the person detail record', async ({ page }) => {
  await page.goto('/people/ama-owusu');

  const roadmap = page.getByRole('region', { name: 'Relationship roadmap' });

  await expect(roadmap).toContainText('Visitor');
  await expect(roadmap).toContainText('Member');
  await expect(roadmap).toContainText('Bible Study');
  await expect(page.getByText('Person type', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Assimilation completed', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^Recognised /)).toHaveCount(0);
});
