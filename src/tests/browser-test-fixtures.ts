import { test as base, expect, Page } from '@playwright/test';
import { createDb, createUser, cleanupUserData } from './test-db.js';
import { createContext } from '../context.js';
import type { AppContext } from '../type.js';

const db = createDb();

let cachedContext: AppContext | null = null;
const getContext = async () => cachedContext ?? (cachedContext = await createContext());

export const test = base.extend<{ email: string }>({
    // Workers share one database, so each worker owns one user.
    email: async ({}, use, { workerIndex }) => {
        const email = `worker-${workerIndex}@example.com`;
        // An interrupted run can leave data behind.
        await cleanupUserData(db, email);
        await use(email);
        await cleanupUserData(db, email);
    },
});

export { expect };

export async function authenticateUser(page: Page, email: string) {
    const user = await createUser(db, email);
    const ctx = await getContext();
    const token = ctx.utils.auth.generateMagicLink({ email });

    await page.goto(`/auth/magic/${token}`);
    await page.waitForURL('/actions', { timeout: 5000 });

    return user;
}

export async function loginUser(page: Page, email: string) {
    await authenticateUser(page, email);
    await expect(page).toHaveURL('/actions');
}

export async function openLoginDialog(page: Page) {
    await page.goto('/');
    await page.getByRole('link', { name: '🔑 Login' }).click();
    await expect(page.getByText('🚀 Send')).toBeVisible();
}

export async function submitEmailForMagicLink(page: Page, email: string) {
    await openLoginDialog(page);
    await page.getByLabel('📧 Email Address').fill(email);
    await page.getByRole('button', { name: '🚀 Send' }).click();
    await page.waitForURL('/', { timeout: 5000 }).catch(() => {});
}

export async function expectUserLoggedIn(page: Page) {
    await expect(page).toHaveURL('/actions');
    await expect(page.locator('body')).toContainText('Welcome');
}

export async function expectUserLoggedOut(page: Page) {
    await expect(page.getByRole('link', { name: '🔑 Login' })).toBeVisible();
}

export async function logoutUser(page: Page) {
    await page.locator('summary').click();
    await page.locator('a[href="/logout"]').click();
    await expect(page).toHaveURL('/');
}
