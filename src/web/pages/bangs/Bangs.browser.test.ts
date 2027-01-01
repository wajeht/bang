import { expect, test } from '@playwright/test';

test('visitors look through the built-in bangs', async ({ page }) => {
    await page.goto('/bangs');
    await expect(page.getByRole('row')).toHaveCount(101);
    await expect(page.getByRole('row').nth(1)).toContainText('Wikipedia');
    await page.getByRole('textbox', { name: 'Search built-in bangs' }).fill('!mojo');
    await expect(page.getByRole('link', { name: 'boxofficemojo.com' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Popularity' }).click();
    await expect(page).toHaveURL(/sort=popularity/);
    await expect(page.getByRole('button', { name: 'Prepare all previews' })).toHaveCount(0);
});
