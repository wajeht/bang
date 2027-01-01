import { expect, test } from '@playwright/test';

test('people log in with an emailed link and log out again', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Log in' }).click();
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
    await page.getByRole('link', { name: 'Log in' }).click();
    await expect(page.getByLabel('Email')).toHaveValue('ana@example.com');
});

test('a used link asks for a new one', async ({ page }) => {
    await page.goto('/login#used');
    await expect(page.getByText('This link has expired. Ask for a new one.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send link' })).toBeVisible();
});
