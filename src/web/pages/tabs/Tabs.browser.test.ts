import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('a tab group gets pages and opens them together', async ({ page, context }) => {
    await signIn(page, 'tabs');
    await page.goto('/tabs');
    await page.getByRole('button', { name: 'New tab group' }).first().click();
    await page.getByLabel('Title').fill('Work');
    await page.getByLabel('Trigger').fill('work');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: 'Details of Work' }).click();
    for (const path of ['healthz', 'robots.txt']) {
        await page.getByRole('button', { name: 'Add a page' }).click();
        await page.getByLabel('Title').fill(path);
        await page.getByLabel('Address').fill('http://127.0.0.1:4173/' + path);
        await page.getByRole('button', { name: 'Save' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await expect(page.getByRole('row', { name: /!work/ })).toContainText('2');

    await page.goto('/');
    await page.goto('/?q=!work');
    await expect.poll(() => context.pages().length).toBe(3);
    await expect(page).toHaveURL('/');

    await page.goto('/tabs?q=robots');
    await expect(page.getByRole('link', { name: 'robots.txt', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'healthz' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Delete robots.txt' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Page deleted')).toBeVisible();
});

test('blocked pages can be opened by hand', async ({ page }) => {
    await signIn(page, 'blocked');
    const group = await page.request.post('/api/tabs', { data: { title: 'Work', trigger: 'w' } });
    const { id } = await group.json();
    await page.request.post(`/api/tabs/${id}/items`, {
        data: { title: 'Mail', url: 'https://mail.test' },
    });
    await page.addInitScript(() => (window.open = () => null));
    await page.goto(`/tabs/${id}/launch`);
    await expect(page.getByText('Your browser blocked some pages')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Mail' })).toBeVisible();
});
