import { expect, test } from '@playwright/test';

test('keeps Owner navigation readable and the account pinned at desktop heights', async ({
  page
}) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@church.org');
  await page.getByRole('textbox', { name: 'Password' }).fill('prototype-password');
  await page.getByRole('button', { name: 'Sign in to workspace' }).click();

  const sidebar = page.locator('#application-sidebar');
  const footer = sidebar.locator('.v2-sidebar-footer');
  const navigation = sidebar.getByRole('navigation', { name: 'Product areas' });

  await footer.getByRole('button', { name: /Switch role, currently Admin/ }).click();
  await footer.getByRole('option', { name: /^Owner$/ }).click();
  await expect(footer.locator('.v2-footer-role')).toHaveText('Owner');

  for (const height of [1000, 960, 928, 901, 900, 768]) {
    await page.setViewportSize({ width: 1440, height });
    const overflow = await navigation.evaluate(
      (element) => element.scrollHeight - element.clientHeight
    );

    expect(overflow).toBeLessThanOrEqual(1);
    const labels = navigation.locator('.navigation-group-label');

    for (const label of await labels.all()) {
      await label.scrollIntoViewIfNeeded();
      const bounds = (await label.boundingBox())!;
      const navBounds = (await navigation.boundingBox())!;

      expect(bounds.height).toBeGreaterThan(10);
      expect(bounds.y).toBeGreaterThanOrEqual(navBounds.y - 1);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(navBounds.y + navBounds.height + 1);
    }
    const footerBounds = (await footer.boundingBox())!;

    expect(footerBounds.y + footerBounds.height).toBeLessThanOrEqual(height);
  }

  await page.setViewportSize({ width: 1440, height: 500 });
  await expect
    .poll(() => navigation.evaluate((element) => element.scrollHeight > element.clientHeight))
    .toBe(true);
  await sidebar.getByRole('link', { name: 'Feedback' }).focus();
  await expect(sidebar.getByRole('link', { name: 'Feedback' })).toBeInViewport();
  const footerBounds = (await footer.boundingBox())!;

  expect(footerBounds.y + footerBounds.height).toBeLessThanOrEqual(500);

  await sidebar.getByRole('button', { name: 'Collapse application navigation' }).click();
  await page.keyboard.press('Tab');
  await sidebar.getByRole('link', { name: 'Feedback' }).focus();
  await expect(sidebar.getByRole('link', { name: 'Feedback' })).toBeInViewport();
  await expect.poll(() => navigation.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  const tooltip = sidebar.getByRole('link', { name: 'Feedback' }).locator('.nav-tooltip');
  const linkBounds = (await sidebar.getByRole('link', { name: 'Feedback' }).boundingBox())!;
  const tooltipBounds = (await tooltip.boundingBox())!;

  await expect(tooltip).toHaveCSS('position', 'fixed');
  await expect(tooltip).toHaveCSS('opacity', '1');
  expect(tooltipBounds.x).toBeGreaterThan(72);
  expect(
    Math.abs(tooltipBounds.y + tooltipBounds.height / 2 - (linkBounds.y + linkBounds.height / 2))
  ).toBeLessThan(2);

  for (const height of [768, 740]) {
    await page.setViewportSize({ width: 1440, height });
    await sidebar.getByRole('link', { name: 'Feedback' }).focus();
    await expect(sidebar.getByRole('link', { name: 'Feedback' })).toBeInViewport();
    const link = (await sidebar.getByRole('link', { name: 'Feedback' }).boundingBox())!;
    const nav = (await navigation.boundingBox())!;

    expect(link.y + link.height).toBeLessThanOrEqual(nav.y + nav.height + 1);
  }
});
