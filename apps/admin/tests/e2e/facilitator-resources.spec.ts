import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const groups = [
  { label: 'School facilitator', filename: 'Cohort – week one.txt', contents: 'School materials' },
  { label: 'Facilitator', filename: 'Sunday discussion.txt', contents: 'Facilitator materials' }
];

async function switchRole(page: Page, name: string) {
  const sidebar = page.locator('#application-sidebar');

  await sidebar.getByRole('button', { name: /Switch role/ }).click();
  await sidebar.getByRole('option', { name, exact: true }).click();
  await expect(sidebar.locator('.v2-footer-role')).toHaveText(name);
  await expect(page).not.toHaveURL(/\/home-v2\/resources$/);
  await sidebar.getByRole('link', { name: 'Resources', exact: true }).click();
  await expect(page).toHaveURL(/\/home-v2\/resources$/);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'eglise-prototype-session-v1',
      JSON.stringify({
        administrator: { email: 'admin@example.test', name: 'Resource admin' },
        churchName: 'Resource test church',
        signedIn: true,
        version: 1
      })
    );
  });
  await page.goto('/home-v2/resources');
});

for (const uploader of ['Admin', 'Owner']) {
  test(`${uploader} shares files with each facilitator group and recipients download their own materials`, async ({
    page
  }) => {
    if (uploader === 'Owner') await switchRole(page, 'Owner');

    for (const group of groups) {
      await page.getByRole('combobox', { name: 'Facilitator group' }).click();
      await page.getByRole('option', { name: group.label, exact: true }).click();
      await page.getByLabel('Choose a file').setInputFiles({
        name: group.filename,
        mimeType: 'text/plain',
        buffer: Buffer.from(group.contents)
      });
      await page.getByRole('button', { name: 'Upload file' }).click();
      await expect(page.getByLabel(`Download ${group.filename}`)).toBeVisible();
    }

    for (const group of groups) {
      await switchRole(page, group.label);
      await page.reload();
      const file = page.getByLabel(`Download ${group.filename}`);

      await expect(file).toBeVisible();
      const other = groups.find((item) => item !== group)!;

      await expect(page.getByText(other.filename, { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Choose a file')).toHaveCount(0);
      await expect(page.getByRole('combobox', { name: 'Facilitator group' })).toHaveCount(0);
      const downloading = page.waitForEvent('download');

      await file.click();
      const download = await downloading;

      expect(download.suggestedFilename()).toBe(group.filename);
      expect(await readFile((await download.path())!, 'utf8')).toBe(group.contents);
    }
    await switchRole(page, 'Owner');
    await expect(page.getByLabel('Choose a file')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Church media' })).toBeVisible();
  });
}

test('browse and drop both stage one file for an explicit upload', async ({ page }) => {
  const picker = page.getByLabel('Choose a file', { exact: true });
  const upload = page.getByRole('button', { name: 'Upload file' });

  await expect(upload).toBeDisabled();
  await picker.focus();
  const choosing = page.waitForEvent('filechooser');

  await picker.press('Enter');
  await (
    await choosing
  ).setFiles({
    name: 'first.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('First draft')
  });
  await expect(page.getByText('first.txt', { exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'Facilitator group' }).click();
  await page.getByRole('option', { name: 'School facilitator', exact: true }).click();
  await expect(upload).toBeDisabled();
  await expect(page.getByText('first.txt', { exact: true })).toHaveCount(0);

  await picker.setInputFiles({
    name: 'empty.txt',
    mimeType: 'text/plain',
    buffer: Buffer.alloc(0)
  });
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(upload).toBeDisabled();

  async function drop(names: string[], target = picker) {
    const transfer = await page.evaluateHandle((filenames) => {
      const data = new DataTransfer();

      for (const filename of filenames) {
        data.items.add(new File(['x'.repeat(2048)], filename, { type: 'text/plain' }));
      }

      return data;
    }, names);

    try {
      await target.dispatchEvent('drop', { dataTransfer: transfer });
    } finally {
      await transfer.dispose();
    }
  }

  await drop(['one.txt', 'two.txt']);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(upload).toBeDisabled();
  await drop(['draft.txt']);
  await drop(['discussion.txt'], page.getByRole('button', { name: /remove/i }));
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('discussion.txt', { exact: true })).toBeVisible();
  expect(await picker.evaluate((input: HTMLInputElement) => input.files?.[0]?.name)).toBe(
    'discussion.txt'
  );
  await expect(page.getByText(/^2(?:\.0)? KiB$/i)).toBeVisible();
  await expect(page.getByLabel('Download discussion.txt')).toHaveCount(0);
  await upload.click();
  await expect(page.getByLabel('Download discussion.txt')).toBeVisible();
  await expect(upload).toBeDisabled();
});

test('removes a staged file and allows choosing the same file again', async ({ page }) => {
  const picker = page.getByLabel('Choose a file', { exact: true });
  const upload = page.getByRole('button', { name: 'Upload file' });
  const draft = { name: 'outline.txt', mimeType: 'text/plain', buffer: Buffer.from('Week one') };
  const limitHint = page.getByText(
    'One file per upload, up to 5 MiB. Compress larger files first.'
  );

  await expect(limitHint).toBeVisible();
  await picker.setInputFiles(draft);
  await expect(limitHint).toBeVisible();
  await expect(picker).toHaveAccessibleDescription(/One file per upload, up to 5 MiB/);
  const remove = page.getByRole('button', { name: /remove/i });

  await expect(remove).toBeVisible();
  await remove.focus();
  await remove.press('Enter');
  await expect(picker).toBeFocused();
  await expect(remove).toHaveCount(0);
  await expect(upload).toBeDisabled();
  await expect(page.getByLabel('Download outline.txt')).toHaveCount(0);
  expect(await picker.evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);

  await picker.setInputFiles(draft);
  await expect(upload).toBeEnabled();
  await upload.click();
  await expect(page.getByLabel('Download outline.txt')).toBeVisible();
});

test('enforces the 5 MiB limit when choosing a file', async ({ page }) => {
  const picker = page.getByLabel('Choose a file', { exact: true });
  const upload = page.getByRole('button', { name: 'Upload file' });
  const limit = 5 * 1024 * 1024;
  const file = { name: 'guide.pdf', mimeType: 'application/pdf' };

  await picker.setInputFiles({ ...file, buffer: Buffer.alloc(limit + 1) });
  await expect(page.getByRole('alert')).toContainText('5 MiB');
  await expect(upload).toBeDisabled();

  await picker.setInputFiles({ ...file, buffer: Buffer.alloc(limit) });
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(upload).toBeEnabled();
});
