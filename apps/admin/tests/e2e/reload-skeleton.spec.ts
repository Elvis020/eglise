import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

const screens = [
  {
    role: 'owner',
    path: '/home-v2/reports/sunday?period=year&date=2026-12-04',
    heading: 'Sunday service'
  },
  {
    role: 'owner',
    path: '/home-v2/resources?guide=word-digest',
    heading: 'Word Digest attendance'
  },
  { role: 'owner', path: '/home-v2/finance/offering', heading: 'Offering' },
  { role: 'owner', path: '/home-v2/announcements?date=2010-01-01', heading: 'Announcements' },
  {
    role: 'school_facilitator',
    path: '/home-v2/schools/healing',
    heading: 'Healing & Deliverance'
  },
  { role: 'facilitator', path: '/home-v2/feedback', heading: 'No feedback yet.' },
  { role: 'admin', path: '/home-v2', heading: 'People directory' },
  { role: 'admin', path: '/care-school', heading: 'Shape the programme before tracking people.' }
];

for (const { role, path, heading } of screens) {
  test(`hard reload of ${path} waits for the ${role} workspace`, async ({ page }) => {
    await page.addInitScript((savedRole) => {
      localStorage.setItem(
        'eglise-prototype-session-v1',
        JSON.stringify({
          administrator: { email: 'test@eglise.test', name: 'Workspace tester' },
          churchName: 'Eglise',
          signedIn: true,
          version: 1
        })
      );
      sessionStorage.setItem('eglise-v2-active-role', savedRole);
    }, role);
    await page.goto(path);

    const settled = page.getByRole('heading', { name: heading, exact: true });

    await expect(settled).toBeVisible();
    const url = new URL(page.url());
    let resume = () => {};
    const hydration = new Promise<void>((resolve) => {
      resume = resolve;
    });

    // A cold reload can paint the server HTML long before the browser entry downloads.
    await page.route('**/_app/immutable/entry/start.*.js', async (route) => {
      await hydration;
      await route.continue();
    });

    try {
      await page.reload({ waitUntil: 'commit' });
      const main = page.getByRole('main');
      const loader = main.locator('[data-skeleton]');

      await expect(loader).toBeVisible();
      await expect(loader).toHaveAttribute('data-skeleton', url.pathname);
      await expect(loader).toHaveAttribute('aria-busy', 'true');
      await expect(main.getByRole('heading')).toHaveCount(0);
      await expect(main.getByRole('link')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Switch role/ })).toHaveCount(0);
      if (url.pathname === '/home-v2/reports/sunday') {
        await expect(loader.locator('.stats-skeleton').first()).toBeVisible();
      }
    } finally {
      resume();
    }

    await expect(settled).toBeVisible();
    await expect(page.getByRole('main').locator('[data-skeleton]')).toHaveCount(0);
    await expect(page).toHaveURL(url.href);
    if (url.pathname === '/home-v2/finance/offering') {
      await expect(page.getByRole('link', { name: 'Record offering' })).toHaveCount(0);
    }
    if (url.pathname === '/home-v2/announcements') {
      await expect(
        page.getByText('No approved notices have been added for this week.')
      ).toBeVisible();
    }
  });
}
