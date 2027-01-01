import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { signIn } from '../../../test/helpers/browser.ts';

const content = `# Servers

Connect to <host> with \`ssh\`, see [the docs](https://docs.test).

\`\`\`js
const port = 22;
\`\`\`

<img src="x" onerror="document.title = 'broken'">
<script>document.title = 'broken'</script>`;

test('notes are written, read, changed and taken along', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await signIn(page, 'notes');
    await page.goto('/notes');
    await page.getByRole('button', { name: 'New note' }).first().click();
    await page.getByLabel('Title').fill('Servers: all/most');
    await page.getByRole('textbox', { name: 'Text' }).fill(content);
    await page.getByRole('tab', { name: 'Preview' }).click();
    await expect(page.getByRole('heading', { name: 'Servers', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Write' }).click();
    await expect(page.getByRole('textbox', { name: 'Text' })).toHaveValue(content);
    await page.getByRole('button', { name: 'Save' }).click();

    await expect(page).toHaveURL(/\/notes\/\d+$/);
    await expect(page.getByText('Connect to <host> with ssh')).toBeVisible();
    await expect(page.getByText("<script>document.title = 'broken'</script>")).toBeVisible();
    await expect(page.locator('.hljs-keyword')).toHaveText('const');
    await expect(page.getByRole('link', { name: 'the docs' })).toHaveAttribute('target', '_blank');
    await expect(page).toHaveTitle(/^Servers: all\/most/);

    await page.getByRole('button', { name: 'Copy' }).click();
    await expect(page.getByText('Note copied')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(content);
    await page.getByRole('button', { name: 'More actions' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('menuitem', { name: 'Download' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('Servers- all-most.md');
    expect(await readFile(await file.path(), 'utf8')).toBe(content);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Pin' }).click();
    await expect(page.getByText('Pinned', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Title').fill('Machines');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { name: 'Machines' })).toBeVisible();

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await expect(page).toHaveURL('/notes');
    await expect(page.getByText('No notes yet')).toBeVisible();
});

test('unsaved changes to a note are not lost by accident', async ({ page, context }) => {
    await signIn(page, 'writer');
    const note = await page.request.post('/api/notes', { data: { title: 'Plan', content: 'Old' } });
    const address = `/notes/${(await note.json()).id}`;
    const text = page.getByRole('textbox', { name: 'Text' });
    const question = page.getByRole('alertdialog', { name: 'Leave without saving?' });
    await page.goto(address);
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('link', { name: 'Cancel' }).click();
    await expect(page).toHaveURL(address);

    await page.getByRole('link', { name: 'Edit' }).click();
    await text.fill('New');
    await page.getByRole('link', { name: 'Bookmarks' }).click();
    await question.getByRole('button', { name: 'Cancel' }).click();
    await page.goBack();
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(text).toHaveValue('New');
    await expect(page).toHaveURL(address + '/edit');

    await page.getByRole('button', { name: 'Menu of writer' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await question.getByRole('button', { name: 'Cancel' }).click();
    expect((await page.request.get('/api/notes')).status()).toBe(200);

    const asked = page.waitForEvent('dialog');
    await page.evaluate(() => setTimeout(() => location.reload()));
    await (await asked).dismiss();
    await expect(text).toHaveValue('New');

    // The login ended in the meantime.
    const cookies = await context.cookies();
    await context.clearCookies();
    await page.getByRole('button', { name: 'Save' }).click();
    await question.getByRole('button', { name: 'Cancel' }).click();
    await expect(text).toHaveValue('New');
    await context.addCookies(cookies);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page).toHaveURL(address);
    await expect(page.getByText('New', { exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Edit' }).click();
    await text.fill('Newer');
    await page.getByRole('link', { name: 'Bookmarks' }).click();
    await question.getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL('/bookmarks');
});

test('notes show as a table or as cards', async ({ page }) => {
    await signIn(page, 'note-cards');
    await page.request.post('/api/notes', { data: { title: 'Plan', content: '**Buy** milk' } });
    await page.goto('/notes');
    await expect(page.getByRole('row', { name: /Plan/ })).toContainText('Buy milk');
    await page.getByRole('button', { name: 'Show as cards' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Plan' })).toContainText('Buy milk');
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.reload();
    await page.getByRole('link', { name: 'Plan' }).click();
    await expect(page.getByRole('heading', { name: 'Plan' })).toBeVisible();
});

test('a hidden note asks for the password', async ({ page }) => {
    await signIn(page, 'hidden-note');
    await page.request.put('/api/account/hidden-password', { data: { password: 'secret-words' } });
    const note = await page.request.post('/api/notes', {
        data: { title: 'Diary', content: 'Dear diary', hidden: true },
    });
    const { id } = await note.json();
    await page.goto(`/notes/${id}`);
    await page.getByLabel('Password for hidden items').fill('secret-words');
    await page.getByRole('button', { name: 'Unlock' }).click();
    await expect(page.getByText('Dear diary')).toBeVisible();
});
