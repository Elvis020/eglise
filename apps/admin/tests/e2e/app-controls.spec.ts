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

for (const width of [320, 390, 428, 960, 961, 1440]) {
  test(`uses in-app controls and ordered mobile navigation at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/welfare');
    await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
    const navigation = page.getByRole('navigation', { name: 'Mobile quick navigation' });

    if (width <= 960) {
      await expect(navigation.locator('button, a')).toHaveText(['Home', 'Settings', 'Menu']);
      const home = await navigation.getByRole('link', { name: 'Home', exact: true }).boundingBox();
      const settingsLink = navigation.getByRole('link', { name: 'Settings', exact: true });
      const settings = await settingsLink.boundingBox();
      const menu = await navigation
        .getByRole('button', { name: 'Menu', exact: true })
        .boundingBox();

      expect(settings!.x).toBeGreaterThan(home!.x);
      expect(menu!.x).toBeGreaterThan(settings!.x);

      for (const control of [home, settings, menu]) {
        expect(control!.height).toBeGreaterThanOrEqual(44);
        expect(control!.width).toBeGreaterThanOrEqual(44);
        expect(control!.width).toBeCloseTo(home!.width, 0);
      }

      // Prototype access includes Settings. Hiding only that rendered slot verifies that
      // the production two-item permission state still distributes its actual controls evenly.
      await settingsLink.evaluate((link) => {
        link.style.display = 'none';
      });
      const permittedItemBounds = await navigation.locator('button, a').evaluateAll((controls) =>
        controls
          .filter((control) => getComputedStyle(control).display !== 'none')
          .map((control) => {
            const bounds = control.getBoundingClientRect();

            return { width: bounds.width, x: bounds.x };
          })
      );

      expect(permittedItemBounds).toHaveLength(2);
      expect(permittedItemBounds[0].x).toBeLessThan(permittedItemBounds[1].x);
      expect(permittedItemBounds[0].width).toBeCloseTo(permittedItemBounds[1].width, 0);

      await navigation.locator('.mobile-quick-settings').evaluate((link) => {
        link.style.removeProperty('display');
      });

      await expect(page.getByRole('button', { name: 'Open application navigation' })).toHaveCount(
        0
      );
      await page.getByRole('button', { name: /^Filters/ }).click();
    } else {
      await expect(navigation).not.toBeVisible();
    }

    await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
    const status = page.getByRole('combobox', { name: 'Payment status' });

    await status.click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await status.press('End');
    await status.press('Escape');
    await expect(status).toBeFocused();
    await expect(status).toHaveText('All payments');
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await status.click();
    await page.getByRole('option', { name: 'Paid', exact: true }).click();
    await expect(status).toHaveText('Paid');
    await status.click();
    if (width <= 960) {
      const menu = await page.getByRole('listbox').boundingBox();
      const nav = await navigation.boundingBox();

      expect(menu!.y + menu!.height).toBeLessThanOrEqual(nav!.y);
    }
    await page.screenshot({ path: `test-results/app-controls-${width}.png`, fullPage: true });
    await status.press('Escape');
    await status.click();
    await page.getByRole('option', { name: 'All payments', exact: true }).click();
    await page
      .getByRole('button', { name: /^Mark as paid:/ })
      .first()
      .click();
    const paymentDialog = page.getByRole('dialog', { name: 'Record support payment' });

    await expect(paymentDialog).toBeVisible();
    await paymentDialog.getByRole('button', { name: 'Open calendar', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Calendar', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await paymentDialog.getByRole('button', { name: 'Cancel' }).click();
  });
}

test('keeps the phone drawer compact, full-width, and scroll-safe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 428, height: 844 });
  await page.goto('/people');

  const quickNavigation = page.getByRole('navigation', { name: 'Mobile quick navigation' });
  const menuButton = quickNavigation.getByRole('button', { name: 'Menu', exact: true });

  await expect(quickNavigation).toBeVisible();
  await page.screenshot({ path: 'test-results/mobile-nav-closed-428.png' });
  await menuButton.click();

  const drawer = page.getByRole('dialog', { name: 'Navigate' });
  const primaryNavigation = drawer.getByRole('navigation', { name: 'Primary mobile navigation' });
  const close = drawer.getByRole('button', { name: 'Close application navigation' });
  const footer = drawer.locator('.mobile-navigation-footer');
  const scrollRegion = drawer.locator('[data-mobile-navigation-scroll]');

  await expect(drawer).toBeVisible();
  await expect(quickNavigation).toBeHidden();
  await expect(page.locator('.mobile-bottom-navigation')).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('.mobile-bottom-navigation')).toHaveCSS('opacity', '0');
  await expect(close).toBeFocused();
  await expect(
    primaryNavigation.getByRole('link', { name: 'People & Membership' })
  ).toHaveAttribute('aria-current', 'page');
  await expect(drawer.getByRole('link', { name: 'Feedback' })).toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Log out' })).toBeVisible();

  const drawerBounds = await drawer.boundingBox();
  const drawerHeader = drawer.locator('.mobile-navigation-header');
  const title = drawer.locator('.mobile-navigation-title');
  const churchName = title.locator('.dialog-context');
  const navigateLabel = title.getByRole('heading', { name: 'Navigate' });

  expect(drawerBounds!.x).toBeCloseTo(0, 0);
  expect(drawerBounds!.width).toBeCloseTo(428, 0);
  await expect(churchName).toBeVisible();
  await expect(navigateLabel).toBeVisible();
  const churchNameBounds = await churchName.boundingBox();
  const navigateLabelBounds = await navigateLabel.boundingBox();

  expect(
    Math.abs(
      churchNameBounds!.y +
        churchNameBounds!.height / 2 -
        (navigateLabelBounds!.y + navigateLabelBounds!.height / 2)
    )
  ).toBeLessThanOrEqual(4);
  expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const topbarHeight = (await page.locator('.mobile-topbar').boundingBox())!.height;

  expect((await drawerHeader.boundingBox())!.height).toBeLessThanOrEqual(topbarHeight + 1);

  const people = primaryNavigation.getByRole('link', { name: 'People & Membership' });
  const attendance = primaryNavigation.getByRole('link', { name: 'Attendance', exact: true });
  const reports = primaryNavigation.getByRole('link', { name: 'Reports', exact: true });
  const essentialsGroup = primaryNavigation.locator('.mobile-navigation-group').first();
  const peopleBounds = await people.boundingBox();
  const attendanceBounds = await attendance.boundingBox();
  const reportsBounds = await reports.boundingBox();

  expect(peopleBounds!.width).toBeCloseTo((await essentialsGroup.boundingBox())!.width, 0);
  expect(attendanceBounds!.width).toBeCloseTo(reportsBounds!.width, 0);
  expect(attendanceBounds!.x).toBeLessThan(reportsBounds!.x);
  expect(attendanceBounds!.y).toBeCloseTo(reportsBounds!.y, 0);
  await page.screenshot({ path: 'test-results/mobile-nav-drawer-428.png' });

  const longLabel = 'Rapports pastoraux et administratifs pour toute la communauté';

  await reports.locator('span').evaluate((span, label) => (span.textContent = label), longLabel);
  const expandedLink = primaryNavigation.getByRole('link', { name: longLabel });

  expect((await expandedLink.boundingBox())!.width).toBeCloseTo(
    (await essentialsGroup.boundingBox())!.width,
    0
  );
  await expect
    .poll(() =>
      drawer.locator('.mobile-navigation-sheet').evaluate((sheet) => {
        return sheet.getBoundingClientRect().bottom - window.innerHeight;
      })
    )
    .toBeCloseTo(0, 0);
  const scrollClientHeightBeforeResize = await scrollRegion.evaluate(
    (region) => region.clientHeight
  );

  await page.setViewportSize({ width: 428, height: 480 });
  await expect(scrollRegion).toBeVisible();

  const openedGeometry = await page.evaluate(() => {
    const dialog = document.querySelector<HTMLDialogElement>('.mobile-navigation-dialog');
    const sheet = document.querySelector<HTMLElement>('.mobile-navigation-sheet');
    const backdrop = dialog ? getComputedStyle(dialog, '::backdrop') : undefined;
    const sheetBounds = sheet?.getBoundingClientRect();

    return {
      backdropColor: backdrop?.backgroundColor ?? '',
      sheetBottom: sheetBounds?.bottom ?? 0,
      viewportHeight: window.innerHeight
    };
  });

  expect(openedGeometry.backdropColor).not.toBe('rgba(0, 0, 0, 0)');
  expect(openedGeometry.sheetBottom).toBeCloseTo(openedGeometry.viewportHeight, 0);
  await expect
    .poll(() =>
      page.evaluate((beforeResizeClientHeight) => {
        const header = document.querySelector<HTMLElement>('.mobile-navigation-header');
        const scrollRegion = document.querySelector<HTMLElement>('[data-mobile-navigation-scroll]');

        return (
          window.innerHeight === 480 &&
          (header?.getBoundingClientRect().top ?? -1) >= 0 &&
          (scrollRegion?.clientHeight ?? beforeResizeClientHeight) < beforeResizeClientHeight
        );
      }, scrollClientHeightBeforeResize)
    )
    .toBe(true);

  const footerBeforeScroll = await footer.boundingBox();

  const scrollPosition = await scrollRegion.evaluate((region) => {
    region.scrollTop = region.scrollHeight;

    return region.scrollTop;
  });

  expect(scrollPosition).toBeGreaterThan(0);
  await expect(
    primaryNavigation.getByRole('link', { name: 'Settings', exact: true })
  ).toBeVisible();

  const footerAfterScroll = await footer.boundingBox();
  const finalLink = await primaryNavigation
    .getByRole('link', { name: 'Settings', exact: true })
    .boundingBox();

  expect(footerAfterScroll!.y).toBeCloseTo(footerBeforeScroll!.y, 0);
  expect(footerAfterScroll!.height).toBeCloseTo(footerBeforeScroll!.height, 0);
  expect(finalLink!.y + finalLink!.height).toBeLessThanOrEqual(footerAfterScroll!.y);

  const targetSizes = await drawer.locator('a, button').evaluateAll((elements) =>
    elements.map((element) => {
      const bounds = element.getBoundingClientRect();

      return { height: bounds.height, width: bounds.width };
    })
  );

  for (const target of targetSizes) {
    expect(target.height).toBeGreaterThanOrEqual(44);
    expect(target.width).toBeGreaterThanOrEqual(44);
  }

  await close.click();
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();

  await menuButton.click();
  await page.mouse.click(8, 8);
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test('keeps every phone destination on its own row at 320px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto('/people');
  await page
    .getByRole('navigation', { name: 'Mobile quick navigation' })
    .getByRole('button', { name: 'Menu', exact: true })
    .click();

  const drawer = page.getByRole('dialog', { name: 'Navigate' });
  const navigation = drawer.getByRole('navigation', { name: 'Primary mobile navigation' });
  const people = navigation.getByRole('link', { name: 'People & Membership' });
  const attendance = navigation.getByRole('link', { name: 'Attendance', exact: true });
  const reports = navigation.getByRole('link', { name: 'Reports', exact: true });
  const essentialsGroup = navigation.locator('.mobile-navigation-group').first();

  await expect(drawer).toBeVisible();
  const [peopleBounds, attendanceBounds, reportsBounds, groupBounds] = await Promise.all([
    people.boundingBox(),
    attendance.boundingBox(),
    reports.boundingBox(),
    essentialsGroup.boundingBox()
  ]);

  for (const bounds of [peopleBounds, attendanceBounds, reportsBounds]) {
    expect(bounds!.x).toBeCloseTo(groupBounds!.x, 0);
    expect(bounds!.width).toBeCloseTo(groupBounds!.width, 0);
  }
});

test('keeps the dirty-form logout guard when it is opened from phone navigation', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/welfare/new');

  const menu = page
    .getByRole('navigation', { name: 'Mobile quick navigation' })
    .getByRole('button', { name: 'Menu', exact: true });

  await expect(menu).toBeEnabled();
  await page.getByLabel('Support name').fill('Keep this draft');
  await menu.click();
  await page
    .getByRole('dialog', { name: 'Navigate' })
    .getByRole('button', { name: 'Log out' })
    .click();

  const confirmation = page.getByRole('dialog', { name: 'Leave without saving?' });

  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(/\/welfare\/new$/);
  await expect(page.getByLabel('Support name')).toHaveValue('Keep this draft');
  await expect(menu).toBeFocused();
});

test('calendar period selection updates the report URL through the in-app menu', async ({
  page
}) => {
  await page.goto('/reports?period=month&date=2026-10-11');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
  const period = page.getByRole('combobox', { name: 'Reporting period' });

  await period.click();
  await page.getByRole('option', { name: 'Calendar week' }).click();
  await expect(page).toHaveURL(/period=week&date=2026-10-11/);
  await expect(period).toHaveText('Calendar week');
});

test('custom welfare dropdown-only edits trigger the unsaved guard', async ({ page }) => {
  await page.goto('/welfare/new');
  await expect(page.locator('.sidebar').getByText('Ama Owusu', { exact: true })).toHaveCount(1);
  await expect(page.locator('select, input[type="date"]')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Repeat', exact: true }).click();
  await page.getByRole('option', { name: 'Weekly', exact: true }).click();
  await page.getByRole('link', { name: 'Cancel', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Leave without saving?' });

  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page.getByRole('combobox', { name: 'Repeat', exact: true })).toHaveText('Weekly');
  await page.getByRole('combobox', { name: 'Support type' }).click();
  await page.getByRole('option', { name: 'Emergency assistance', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Repeat', exact: true })).toHaveCount(0);
});

test('keeps mobile form actions reachable above navigation and clears them while typing', async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/people/add');
  const saveButton = page.getByRole('button', { name: 'Save person', exact: true });
  const name = page.getByLabel('Full name', { exact: true });
  const navigation = page.getByRole('navigation', { name: 'Mobile quick navigation' });
  const actions = page.locator('.mobile-task-actions');

  await expect(navigation.getByRole('link', { name: 'Home' })).toHaveAttribute(
    'aria-current',
    'page'
  );
  await expect(actions).toHaveCSS('position', 'sticky');
  await expect(saveButton).toBeInViewport();
  const [saveBounds, navigationBounds] = await Promise.all([
    saveButton.boundingBox(),
    navigation.boundingBox()
  ]);

  expect(saveBounds!.height).toBeGreaterThanOrEqual(44);
  expect(saveBounds!.y).toBeGreaterThan(450);
  expect(saveBounds!.y + saveBounds!.height).toBeLessThanOrEqual(navigationBounds!.y);
  await expect(
    saveButton.evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect();

      return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })
  ).resolves.toBe(true);

  await name.focus();
  await expect(actions).not.toHaveCSS('position', 'sticky');
  await name.press('Tab');
  await page.locator('h1').focus();
  await expect(actions).toHaveCSS('position', 'sticky');
  await page.setViewportSize({ width: 740, height: 390 });
  await expect(actions).not.toHaveCSS('position', 'sticky');
});

test('marks mobile Menu active inside drawer routes and keeps breadcrumbs calm on desktop and phones', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/welfare');

  const navigation = page.getByRole('navigation', { name: 'Mobile quick navigation' });
  const menuButton = navigation.getByRole('button', { name: 'Menu', exact: true });

  await expect(menuButton).toHaveAttribute('data-active', 'true');

  await page.goto('/people');
  await expect(menuButton).not.toHaveAttribute('data-active', 'true');

  await page.goto('/people/kojo-boateng/edit');
  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  const earlierAncestor = breadcrumb.locator('li.breadcrumb-ancestor');
  const parentLink = breadcrumb.getByRole('link', { name: 'Kojo Boateng', exact: true });

  await expect(earlierAncestor).toBeHidden();
  await expect(parentLink).toBeVisible();
  expect((await parentLink.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(earlierAncestor).toBeVisible();
  await expect(
    breadcrumb.getByRole('link', { name: 'People & Membership', exact: true })
  ).toBeVisible();

  await page.goto('/people/add');
  const singleParent = page
    .getByRole('navigation', { name: 'Breadcrumb' })
    .getByRole('link', { name: 'People & Membership', exact: true });

  await expect(singleParent).toHaveCSS('border-top-width', '0px');
});
