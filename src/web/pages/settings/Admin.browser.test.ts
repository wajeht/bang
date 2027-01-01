import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('admins delete users and change the site', async ({ page, browser }) => {
    const other = await browser.newPage();
    await signIn(other, 'leaver');
    await signIn(page, 'admin');
    await page.goto('/settings');
    await page.getByRole('link', { name: 'Users' }).click();
    await expect(page).toHaveURL('/settings/users');
    await expect(page.getByRole('button', { name: 'Actions for admin' })).toHaveCount(0);
    await page.goto('/settings/users?q=leaver');
    await page.getByRole('button', { name: 'Actions for leaver' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Deleted 1 user')).toBeVisible();

    await page.getByRole('link', { name: 'Site' }).click();
    await page.getByLabel('Name').fill('Zap');
    await page.getByRole('switch', { name: 'Footer' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('contentinfo')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Zap' })).toBeVisible();
    await page.getByLabel('Name').fill('Bang');
    await page.getByRole('switch', { name: 'Footer' }).click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('contentinfo')).toBeVisible();

    await signIn(other, 'curious');
    await other.goto('/settings');
    await expect(other.getByRole('link', { name: 'Danger zone' })).toBeVisible();
    await expect(other.getByRole('link', { name: 'Users' })).toHaveCount(0);
    await other.goto('/settings/site');
    await expect(other).toHaveURL('/');
});
