import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('actions are created and changed', async ({ page }) => {
    await signIn(page, 'actions');
    await page.goto('/actions');
    await page.getByRole('button', { name: 'New action' }).first().click();
    await page.getByLabel('Name').fill('Docs');
    await page.getByLabel('Trigger').fill('!Docs');
    await page.getByLabel('Type').selectOption('Search');
    await page.getByLabel('Address').fill('https://docs.test/?q={query}');
    await page.getByRole('button', { name: 'Save' }).click();
    const row = page.getByRole('row', { name: /!docs/ });
    await expect(row).toContainText('search');
    await expect(row).toContainText('Never');

    await page.getByRole('button', { name: 'New action' }).click();
    await page.getByLabel('Name').fill('Twin');
    await page.getByLabel('Trigger').fill('docs');
    await page.getByLabel('Address').fill('https://twin.test');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('!docs already opens “Docs”.')).toBeVisible();
});
