import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('people change their profile and preferences', async ({ page }) => {
    await signIn(page, 'profile');
    await page.goto('/settings');
    await expect(page).toHaveURL('/settings/account');
    await page.getByLabel('Username').fill('Sam');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('button', { name: 'Menu of Sam' })).toBeVisible();

    await page.getByRole('link', { name: 'Preferences' }).click();
    await page.getByLabel('Search with').selectOption('Google');
    await page.getByLabel('Timezone').selectOption('Asia/Tokyo');
    await page.getByLabel('Theme').selectOption('Dark');
    await page.getByLabel('Suggestions').click();
    await page.getByRole('button', { name: 'Save' }).first().click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByLabel('How often').selectOption('Every month');
    await page.getByLabel('Time of day').fill('06:30');
    await page.getByRole('button', { name: 'Save' }).last().click();
    await expect(page.getByText('Reminder preferences saved')).toBeVisible();
    const { user } = await (await page.request.get('/api/auth/me')).json();
    expect(user).toMatchObject({
        searchProvider: 'google',
        timezone: 'Asia/Tokyo',
        theme: 'dark',
        autocomplete: true,
        preferences: { reminders: { frequency: 'monthly', time: '06:30' } },
    });
});

test('a password for hidden items is set, changed and removed', async ({ page }) => {
    await signIn(page, 'hidden-password');
    await page.goto('/settings/account');
    await page.getByLabel('New password', { exact: true }).fill('secret');
    await page.getByLabel('Repeat the new password').fill('secrets');
    await expect(page.getByText('The passwords are different.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Set password' })).toBeDisabled();
    await page.getByLabel('Repeat the new password').fill('secret');
    await page.getByRole('button', { name: 'Set password' }).click();

    await page.getByLabel('Current password').fill('wrong');
    await page.getByRole('button', { name: 'Remove password' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByText('The current password is wrong.')).toBeVisible();
    await page.getByLabel('Current password').fill('secret');
    await page.getByRole('button', { name: 'Remove password' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Set password' })).toBeVisible();
});

test('API keys are shown once and can be deleted', async ({ page, playwright }) => {
    await signIn(page, 'keys');
    await page.goto('/settings/account');
    await page.getByRole('button', { name: 'New key' }).click();
    await page.getByLabel('Name', { exact: true }).fill('Scripts');
    await page.getByRole('button', { name: 'Create' }).click();
    const key = await page.getByRole('alert').getByRole('code').innerText();
    const script = await playwright.request.newContext({
        baseURL: 'http://127.0.0.1:4173',
        extraHTTPHeaders: { Authorization: 'Bearer ' + key },
    });
    expect((await script.get('/api/notes')).status()).toBe(200);
    await page.reload();
    await expect(page.getByText(/Ends in .+ · Last used/)).toBeVisible();
    await expect(page.getByText(key)).toHaveCount(0);
    await page.getByRole('button', { name: 'Delete Scripts' }).click();
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Key deleted')).toBeVisible();
    expect((await script.get('/api/notes')).status()).toBe(401);
});

test('data is exported, deleted and imported again', async ({ page }) => {
    await signIn(page, 'data');
    await page.request.post('/api/notes', { data: { title: 'Plan', content: 'Buy milk' } });
    await page.request.post('/api/bookmarks', {
        data: { title: 'Docs', url: 'https://docs.test' },
    });
    await page.goto('/settings/data');
    await page.getByLabel('Preferences').click();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Export' }).first().click();
    const file = await (await download).path();

    await page.getByRole('link', { name: 'Danger zone' }).click();
    await page.getByRole('button', { name: 'Delete data…' }).click();
    await page.getByLabel('All notes').click();
    await expect(page.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled();
    await page.getByLabel('Type DELETE DATA to confirm').fill('DELETE DATA');
    await page.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Your data is deleted')).toBeVisible();

    await page.getByRole('link', { name: 'Data', exact: true }).click();
    await page.getByLabel('Exported file').setInputFiles(file);
    await page.getByRole('button', { name: 'Import' }).click();
    await expect(page.getByText('Added 1 note', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Import' }).click();
    await expect(page.getByText('Everything was here already')).toBeVisible();
});

test('an account can be deleted', async ({ page }) => {
    await signIn(page, 'leaving');
    await page.goto('/settings/danger-zone');
    await page.getByRole('button', { name: 'Delete account…' }).click();
    await page.getByLabel('Everything, to import it again').click();
    await page.getByLabel('Type DELETE ACCOUNT to confirm').fill('DELETE ACCOUNT');
    await page.getByRole('button', { name: 'Delete my account' }).click();
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
    expect((await page.request.get('/api/notes')).status()).toBe(401);
});
