import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('visitors read how Bang works and its rules', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByText('http://127.0.0.1:4173/?q=%s')).toBeVisible();
    await page.getByRole('link', { name: 'built-in bang' }).click();
    await expect(page).toHaveURL('/bangs');
    for (const [link, title] of [
        ['Privacy', 'Privacy policy'],
        ['Terms', 'Terms of service'],
    ] as const) {
        await page.getByRole('link', { name: link }).click();
        await expect(page.getByRole('heading', { name: title })).toBeVisible();
    }
});

test('lists explain themselves, and the documented API exists', async ({ page }) => {
    await signIn(page, 'reader');
    await page.goto('/bookmarks');
    await page.getByRole('button', { name: 'How to use it' }).click();
    await expect(page.getByRole('dialog').getByText('!find cats')).toBeVisible();

    await page.goto('/api-docs');
    await expect(page.locator('dt').first()).toBeVisible();
    const endpoints = await page.locator('dt').allInnerTexts();
    expect(endpoints.length).toBeGreaterThan(30);
    for (const endpoint of endpoints) {
        const [method = '', path = ''] = endpoint.split(' ');
        const url = '/api' + path.replace('{text}', 'a').replace(/\{\w+\}/g, '999');
        const response = await page.request.fetch(url, {
            method,
            data: method === 'GET' ? undefined : {},
        });
        const body = await response.text();
        expect([200, 202, 400, 404], endpoint).toContain(response.status());
        expect(body, endpoint).not.toContain('"Not found"');
    }
});
