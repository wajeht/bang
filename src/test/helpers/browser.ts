import type { Page } from '@playwright/test';

/** Logs in as someone new, unless the name was used before. */
export async function signIn(page: Page, name: string) {
    const email = `${name}@example.com`;
    await page.request.post('/api/auth/login', { data: { email } });
    const token = await (await page.request.get('/test/login-token?email=' + email)).text();
    await page.request.post('/api/auth/login/confirm', { data: { token } });
}
