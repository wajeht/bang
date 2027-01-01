import { deflateRawSync } from 'node:zlib';
import { expect, test } from '@playwright/test';

test('people log in with an emailed link and log out again', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Log in' }).click();
    await page.getByLabel('Email').fill('Ana@example.com');
    await page.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();

    const response = await page.request.get('/test/login-token?email=ana@example.com');
    await page.goto('/login#' + (await response.text()));
    await expect(page.getByText('Welcome back!')).toBeVisible();
    await expect(page).toHaveURL('/actions');

    await page.getByRole('button', { name: 'Menu of ana' }).click();
    await page.getByRole('menuitem', { name: 'Dark mode' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.evaluate(() => localStorage.removeItem('vueuse-color-scheme'));
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);

    await page.getByRole('button', { name: 'Menu of ana' }).click();
    await page.getByRole('menuitem', { name: 'Log out' }).click();
    await expect(page.getByText('You’re logged out')).toBeVisible();
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByLabel('Email')).toHaveValue('ana@example.com');
});

test('the login opens over the page and leads to the page that asked for it', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Log in to' });
    await page.goto('/about');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(dialog.getByLabel('Email')).toBeFocused();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL('/about');

    await page.goto('/notes?q=plants');
    await dialog.getByLabel('Email').fill('next@example.com');
    await dialog.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('dialog', { name: 'Check your email' })).toBeVisible();
    const response = await page.request.get('/test/login-token?email=next@example.com');
    await page.goto('/login#' + (await response.text()));
    await expect(page).toHaveURL('/notes?q=plants');
});

test('a used link asks for a new one', async ({ page }) => {
    await page.goto('/login#used');
    await expect(page.getByText('This link has expired. Ask for a new one.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send link' })).toBeVisible();
});

test('the captcha can run its check on the page', async ({ page }) => {
    const headers = { 'Access-Control-Allow-Origin': '*' };
    const check = `addEventListener('message', () =>
        parent.postMessage({ type: 'cap:instr', result: { ok: true } }, '*'));
        parent.postMessage({ type: 'cap:ready', nonce: 'n' }, '*');`;
    await page.route('**/api/site', async (route) => {
        const response = await route.fetch();
        const json = { ...(await response.json()), captcha: 'https://cap.jaw.dev/test/' };
        await route.fulfill({ response, json });
    });
    await page.route('https://cdn.jsdelivr.net/**', (route) => route.abort());
    await page.route('https://cap.jaw.dev/test/challenge', (route) => {
        const json = {
            challenge: { c: 1, s: 8, d: 1 },
            token: 'test',
            expires: Date.now() + 60_000,
            instrumentation: deflateRawSync(check).toString('base64'),
        };
        return route.fulfill({ headers, json });
    });
    await page.route('https://cap.jaw.dev/test/redeem', (route) => {
        const success = !route.request().postData()?.includes('instr_error');
        return route.fulfill({
            headers,
            json: { success, token: 'solved', expires: Date.now() + 60_000 },
        });
    });
    await page.goto('/about?login=/actions');
    await page.getByLabel('Email').fill('cap@example.com');
    await expect(page.getByRole('button', { name: 'Send link' })).toBeDisabled();
    await page.getByRole('button', { name: /verify you're a human/ }).click();
    await expect(page.getByRole('button', { name: 'Send link' })).toBeEnabled();
});
