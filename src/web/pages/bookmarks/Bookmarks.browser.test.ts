import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('bookmarks are created, found, changed and deleted', async ({ page }) => {
    await signIn(page, 'bookmarks');
    await page.goto('/bookmarks');
    await expect(page.getByText('No bookmarks yet')).toBeVisible();
    await page.getByRole('button', { name: 'New bookmark' }).first().click();
    await page.getByLabel('Address').fill('https://one.test');
    await page.getByLabel('Title').fill('First page');
    await page.getByLabel('Pinned').click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('row', { name: /First page/ })).toBeVisible();
    for (const title of ['Second', 'Third']) {
        await page.request.post('/api/bookmarks', { data: { title, url: 'https://two.test' } });
    }
    await page.reload();
    await expect(page.getByRole('row')).toHaveCount(4);
    await page.getByRole('button', { name: 'Title' }).click();
    await expect(page).toHaveURL(/sort=title&direction=asc/);
    await expect(page.getByRole('row').nth(2)).toContainText('Second');

    await page.getByRole('textbox', { name: 'Search bookmarks' }).fill('third');
    await expect(page.getByRole('row')).toHaveCount(2);
    await expect(page.locator('mark')).toHaveText('Third');
    await page.getByRole('button', { name: 'Actions for Third' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await page.getByLabel('Title').fill('Changed');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Nothing found for “third”')).toBeVisible();
    await page.getByRole('button', { name: 'Clear the search' }).last().click();

    await page.getByRole('checkbox', { name: 'Select all' }).click();
    await page.getByRole('checkbox', { name: 'Select First page' }).click();
    await page.getByRole('button', { name: 'Delete 2' }).click();
    await expect(page.getByRole('alertdialog')).toContainText('Changed');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Deleted 2 bookmarks')).toBeVisible();
    await expect(page.getByRole('row')).toHaveCount(2);
});

test('a list shows only the chosen columns', async ({ page }) => {
    await signIn(page, 'columns');
    for (const title of ['A', 'B']) {
        await page.request.post('/api/bookmarks', { data: { title, url: 'https://a.test' } });
    }
    await page.goto('/bookmarks');
    await page.getByRole('button', { name: 'Customize the list' }).click();
    await page.getByLabel('Created').click();
    await page.getByLabel('Rows per page').fill('1');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('row')).toHaveCount(2);
    await expect(page.getByRole('columnheader', { name: 'Created' })).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Title' })).toBeVisible();
});

test('hidden bookmarks show up after entering the password', async ({ page }) => {
    await signIn(page, 'secrets');
    await page.request.put('/api/account/hidden-password', { data: { password: 'secret' } });
    const data = { title: 'Secret', url: 'https://secret.test', hidden: true };
    await page.request.post('/api/bookmarks', { data });
    await page.goto('/bookmarks');
    await expect(page.getByText('No bookmarks yet')).toBeVisible();
    await page.getByRole('button', { name: 'Show hidden items' }).click();
    await page.getByLabel('Password for hidden items').fill('secret');
    await page.getByRole('button', { name: 'Unlock' }).click();
    const row = page.getByRole('row', { name: /Secret/ });
    await expect(row.getByRole('img', { name: 'Hidden' })).toBeVisible();
    await page.getByRole('button', { name: 'Actions for Secret' }).click();
    await page.getByRole('menuitem', { name: 'Stop hiding' }).click();
    await page.getByRole('button', { name: 'Leave out hidden items' }).click();
    await expect(page.getByRole('row', { name: /Secret/ })).toBeVisible();
});

test('a bookmark becomes an action and part of a tab group', async ({ page }) => {
    await signIn(page, 'convert');
    await page.request.post('/api/bookmarks', {
        data: { title: 'Docs', url: 'https://docs.test' },
    });
    await page.request.post('/api/tabs', { data: { title: 'Work', trigger: 'work' } });
    await page.goto('/bookmarks');
    const menu = page.getByRole('button', { name: 'Actions for Docs' });
    await menu.click();
    await page.getByRole('menuitem', { name: 'Create an action' }).click();
    await expect(page.getByLabel('Name')).toHaveValue('Docs');
    await page.getByLabel('Trigger').fill('docs');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Action created')).toBeVisible();
    await menu.click();
    await page.getByRole('menuitem', { name: 'Add to a tab group' }).click();
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByText('Added to the tab group')).toBeVisible();
    const { rows } = await (await page.request.get('/api/tabs')).json();
    expect(rows).toMatchObject([{ items: [{ title: 'Docs', url: 'https://docs.test' }] }]);
});

test('titles open the page, and icons say what they do', async ({ page }) => {
    await signIn(page, 'titles');
    const data = { title: 'Docs', url: 'https://docs.test', pinned: true };
    await page.request.post('/api/bookmarks', { data });
    await page.goto('/bookmarks');
    const row = page.getByRole('row', { name: /Docs/ });
    await expect(row.getByRole('link', { name: 'Docs', exact: true })).toHaveAttribute(
        'href',
        'https://docs.test',
    );
    await expect(row.getByRole('img', { name: 'Pinned' })).toBeVisible();
    await page.getByRole('button', { name: 'Customize the list' }).hover();
    await expect(page.getByRole('tooltip')).toHaveText('Customize the list');
    await page.getByRole('button', { name: 'More' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Export for browsers' }).click();
    expect((await download).suggestedFilename()).toContain('.html');
});

test('phones show two lines for each bookmark', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, 'phone');
    for (const title of ['Alpha', 'Beta']) {
        await page.request.post('/api/bookmarks', { data: { title, url: 'https://a.test' } });
    }
    await page.goto('/bookmarks');
    const rows = page.getByRole('main').getByRole('listitem');
    await expect(rows.first()).toContainText('Beta');
    await expect(rows.first()).toContainText('https://a.test');
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.getByLabel('Sort by').selectOption('Title');
    await page.getByRole('button', { name: 'Sort ascending' }).click();
    await expect(rows.first()).toContainText('Alpha');
    await page.getByRole('checkbox', { name: 'Select Alpha' }).click();
    await page.getByRole('button', { name: 'Delete 1' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(rows).toHaveCount(1);
});
