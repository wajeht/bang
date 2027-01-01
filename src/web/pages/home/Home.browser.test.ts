import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('suggestions are chosen with the keyboard', async ({ page }) => {
    await signIn(page, 'home');
    await page.request.patch('/api/account', { data: { autocomplete: true } });
    const actions = [
        {
            name: 'Cat pictures',
            trigger: 'cats',
            url: 'http://127.0.0.1:4173/about',
            type: 'redirect',
        },
        {
            name: 'Cat videos',
            trigger: 'catv',
            url: 'http://127.0.0.1:4173/bangs',
            type: 'redirect',
        },
    ];
    for (const data of actions) await page.request.post('/api/actions', { data });
    const note = { title: 'About cats', content: 'Feed them', pinned: true };
    await page.request.post('/api/notes', { data: note });

    await page.goto('/');
    const field = page.getByRole('combobox', { name: 'Search' });
    await field.fill('cat');
    const options = page.getByRole('option');
    await expect(options).toHaveCount(3);
    await expect(options.first()).toContainText('About cats');
    await field.press('ArrowUp');
    await expect(options.last()).toHaveAttribute('aria-selected', 'true');
    await expect(field).toHaveValue('!cats');
    await field.press('ArrowDown');
    await expect(field).toHaveValue('cat');
    await field.press('Escape');
    await expect(options).toHaveCount(0);

    await field.fill('!cat');
    await expect(options).toHaveCount(2);
    await field.press('ArrowDown');
    await field.press('Enter');
    await expect(page).toHaveURL('/about');
    await expect(page.getByRole('link', { name: 'Actions', exact: true })).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page).toHaveURL('/');
});

test('a command that fails can be corrected', async ({ page }) => {
    await signIn(page, 'command');
    await page.goto('/');
    const field = page.getByRole('combobox', { name: 'Search' });
    await field.fill('!add !docs');
    await field.press('Enter');
    await expect(page.getByRole('heading', { name: 'That didn’t work' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Add a trigger and an address');
    await page.getByLabel('Search or command').fill('!add !docs https://docs.test');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page).toHaveURL('/');
    const { rows } = await (await page.request.get('/api/actions')).json();
    expect(rows).toMatchObject([{ trigger: '!docs' }]);
});

test('hidden actions open after entering the password', async ({ page }) => {
    await signIn(page, 'hidden');
    await page.request.put('/api/account/hidden-password', { data: { password: 'secret' } });
    await page.request.post('/api/actions', {
        data: {
            name: 'Secret',
            trigger: 'secret',
            url: 'http://127.0.0.1:4173/about',
            type: 'redirect',
            hidden: true,
        },
    });
    await page.goto('/?q=!secret');
    await expect(page.getByRole('heading', { name: 'This is hidden' })).toBeVisible();
    await page.getByLabel('Password for hidden items').fill('wrong');
    await page.getByRole('button', { name: 'Unlock and open' }).click();
    await expect(page.getByText('This password is wrong.')).toBeVisible();
    await page.getByLabel('Password for hidden items').fill('secret');
    await page.getByRole('button', { name: 'Unlock and open' }).click();
    await expect(page).toHaveURL('/about');
});
