import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('reminders are created, changed and turned into bookmarks', async ({ page }) => {
    await signIn(page, 'reminders');
    await page.request.patch('/api/account', { data: { timezone: 'America/Chicago' } });
    await page.goto('/reminders');
    await page.getByRole('button', { name: 'New reminder' }).first().click();
    await page.getByLabel('Title').fill('Read this');
    await page.getByLabel('Details').fill('https://read.test');
    await page.getByLabel('When').selectOption('On one day');
    await page.getByLabel('Day').fill('2030-07-01');
    await page.getByLabel('Time').fill('18:30');
    await page.getByRole('button', { name: 'Save' }).click();
    const row = page.getByRole('row', { name: /Read this/ });
    await expect(row).toContainText('Once');
    await expect(row).toContainText('Jul 1, 2030, 6:30 PM');
    await expect(row.getByRole('link', { name: 'https://read.test' })).toBeVisible();

    await page.getByRole('button', { name: 'Actions for Read this' }).click();
    await page.getByRole('menuitem', { name: 'Edit' }).click();
    await expect(page.getByLabel('Time')).toHaveValue('18:30');
    await page.getByLabel('When').selectOption('Every week');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(row).toContainText('Weekly at 6:30 PM');

    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('menuitem', { name: 'Reschedule repeating reminders' }).click();
    await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
    await expect(page.getByText('Rescheduled 1 reminder')).toBeVisible();
    await expect(row).toContainText('Weekly at 9:00 AM');

    await page.getByRole('button', { name: 'Actions for Read this' }).click();
    await page.getByRole('menuitem', { name: 'Create a bookmark' }).click();
    await expect(page.getByLabel('Address')).toHaveValue('https://read.test');
    await page.getByLabel('Delete the reminder afterwards').click();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('No reminders yet')).toBeVisible();
    const { rows } = await (await page.request.get('/api/bookmarks')).json();
    expect(rows).toMatchObject([{ title: 'Read this', url: 'https://read.test' }]);
});
