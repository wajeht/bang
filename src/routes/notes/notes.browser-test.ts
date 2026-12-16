import { test, expect, loginUser } from '../../tests/browser-test-fixtures.js';

const noop = (): void => {};

test.describe('Notes', () => {
    test.beforeEach(async ({ page }) => {
        await loginUser(page, 'notes-test@example.com');
    });

    test('can create a new note', async ({ page }) => {
        await page.goto('/notes');

        await page.getByRole('button', { name: 'Create new note' }).click();

        await expect(page).toHaveURL('/notes/create');
        await expect(page.getByText('📝 Notes / New')).toBeVisible();

        await page.getByLabel('📝 Title').fill('Test Note');
        await page.getByLabel('📄 Content').fill('This is a test note content with **markdown**.');

        await page.getByRole('button', { name: '💾 Save' }).click();

        await expect(page).toHaveURL(/\/notes\/\d+/);
        await expect(page.locator('body')).toContainText('Note created successfully');
        await expect(page.locator('body')).toContainText('Test Note');
    });

    test('reuses a pending Markdown preview when the button is clicked', async ({ page }) => {
        let releasePreview: () => void = noop;

        const pending = new Promise<void>((resolve) => {
            releasePreview = resolve;
        });

        let requests = 0;
        await page.route('**/api/notes/render-markdown', async (route) => {
            requests++;
            await pending;
            await route.continue();
        });

        await page.goto('/notes/create');
        const button = page.getByRole('button', { name: 'Preview', exact: true });
        const content = page.getByLabel('📄 Content');
        const preview = page.locator('#content-preview');

        await button.click();
        await expect(preview).toHaveText('Nothing to preview');
        await page.getByRole('button', { name: 'Edit', exact: true }).click();
        await content.fill('A **draft**');
        await content.hover();
        await button.hover();

        try {
            await expect.poll(() => requests).toBe(1);
            await button.click();
        } finally {
            releasePreview();
        }

        await expect(preview.locator('strong')).toHaveText('draft');
        expect(requests).toBe(1);
    });
});
