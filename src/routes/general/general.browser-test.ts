import {
    test,
    expect,
    loginUser,
    logoutUser,
    openLoginDialog,
    authenticateUser,
    expectUserLoggedIn,
    expectUserLoggedOut,
    submitEmailForMagicLink,
} from '../../tests/browser-test-fixtures.js';

test('can get / page', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Search/);
});

test('keeps the search field within narrow viewports', async ({ page }) => {
    await page.goto('/');
    const search = page.locator('#q');

    for (const width of [320, 375, 414, 768]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(search).toBeInViewport({ ratio: 1 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
});

test('resolves address-bar navigation and a personal override of a built-in bang', async ({
    page,
}) => {
    await loginUser(page, 'address-bar@example.com');
    await page.goto('/?q=%40notes');
    await expect(page).toHaveURL(/\/notes$/);
    const notesUrl = page.url();
    await expect(
        await page.request.post('/api/actions', {
            data: {
                trigger: '!g',
                name: 'My Google',
                actionType: 'search',
                url: `${notesUrl}?search={query}`,
            },
        }),
    ).toBeOK();
    await page.goto('/?' + new URLSearchParams({ q: '!g café & tea' }));
    await expect(page).toHaveURL(`${notesUrl}?search=caf%C3%A9%20%26%20tea`);
    await expect(page.getByRole('searchbox', { name: 'Search notes' })).toHaveValue('café & tea');
});

test('finds a deep note match after shortening the autocomplete query', async ({ page }) => {
    await loginUser(page, 'autocomplete-preview@example.com');
    await page.goto('/settings/account');
    await page.getByRole('checkbox', { name: 'Autocomplete Search on Homepage' }).check();
    await page
        .locator('form[action="/settings/account"]')
        .getByRole('button', { name: '💾 Save' })
        .click();
    await expect(page.locator('body')).toContainText('updated!');

    const preview = 'MiXeD CASE starts here';

    const response = await page.request.post('/api/notes', {
        data: {
            title: 'Autocomplete example',
            content: `${preview}${' details'.repeat(600)} KELVIN and BURIED MARKER${' details'.repeat(20)} KELVIN TAIL`,
        },
    });

    await expect(response).toBeOK();
    await expect(
        await page.request.post('/api/bookmarks', {
            data: {
                title: 'Pinned bookmark with buried marker',
                url: 'https://example.com/autocomplete',
                pinned: true,
            },
        }),
    ).toBeOK();

    await page.goto('/');
    const input = page.locator('#q');
    const suggestion = page.locator('#bangsDropdown [data-type="note"]');

    await input.fill('kelv');
    await expect(suggestion).toBeVisible();

    await input.fill('kelvin absent');
    await expect(suggestion).toBeHidden();
    await input.fill('kelvin absent again');
    await expect(suggestion).toBeHidden();

    await input.fill('kelvin');
    await expect(suggestion).toBeVisible();
    await expect(suggestion).toContainText(preview);

    await input.fill('kelvin tail');
    await expect(suggestion).toBeVisible();

    await input.fill('buried marker');
    await expect(suggestion).toBeVisible();
    await expect(suggestion).toContainText(preview);

    const matches = page.locator('#bangsDropdown li');
    await expect(matches).toHaveText([
        /Pinned bookmark with buried marker/,
        /Autocomplete example/,
    ]);
    await input.press('ArrowDown');
    await expect(matches.first()).toHaveClass('selected');
});

test('loads catalog screenshot previews on hover and keyboard focus', async ({ page }) => {
    await loginUser(page, 'catalog-previews@example.com');
    const requests: Array<string> = [];
    await page.route('https://screenshot.jaw.dev/**', async (route) => {
        requests.push(route.request().url());
        await route.fulfill({
            contentType: 'image/svg+xml',
            body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="158"/>',
        });
    });

    await page.goto('/bangs?per_page=25');
    const previews = page.locator('.preview');
    const firstImage = previews.first().locator('.preview-img');
    await expect(firstImage).toHaveCSS('display', 'none');
    expect(requests).toEqual([]);

    await previews.first().getByRole('link').hover();
    await expect(firstImage).toBeVisible();
    await expect.poll(() => requests.length).toBe(1);

    await previews.nth(12).getByRole('link').focus();
    const focusedImage = previews.nth(12).locator('.preview-img');
    await expect(focusedImage).toBeVisible();
    await expect
        .poll(() => requests)
        .toEqual([
            await firstImage.evaluate((image: HTMLImageElement) => image.src),
            await focusedImage.evaluate((image: HTMLImageElement) => image.src),
        ]);
});

test('can open login dialog', async ({ page }) => {
    await page.goto('/');
    await openLoginDialog(page);

    await expect(
        page.getByText("Enter your email address and we'll send you a magic link to log in."),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: '🚀 Send' })).toBeVisible();
});

test('can submit email for magic link', async ({ page }) => {
    await page.goto('/');
    await submitEmailForMagicLink(page, 'general-test@example.com');

    await expect(page.locator('body')).toContainText('Magic link sent to general-test@example.com');
});

test('can authenticate with magic link', async ({ page }) => {
    await authenticateUser(page, 'general-test@example.com');

    await expect(page).toHaveURL('/actions');
});

test('handles invalid magic link', async ({ page }) => {
    await page.goto('/auth/magic/invalid-token');

    await page.waitForURL('/', { timeout: 5000 });

    await expect(page.locator('body')).toContainText('Magic link has expired or is invalid');

    await expect(page.locator('body')).toContainText('expired or is invalid');
});

test('can logout user', async ({ page }) => {
    await loginUser(page, 'general-test@example.com');
    await expectUserLoggedIn(page);

    await logoutUser(page);
    await expectUserLoggedOut(page);

    await expect(page.locator('body')).toContainText('see ya!');
});

test('redirects authenticated users to actions page', async ({ page }) => {
    await loginUser(page, 'general-test@example.com');

    await page.goto('/');
    await expect(page).toHaveTitle(/Search/);
    await expect(page).toHaveURL('/');

    await expect(page.locator('summary')).toContainText('👤');
    await expect(page.getByRole('link', { name: '🔑 Login' })).not.toBeVisible();
});

test('can navigate through user menu', async ({ page }) => {
    await loginUser(page, 'general-test@example.com');
    await page.goto('/');

    await page.locator('summary').click();

    await expect(page.getByRole('link', { name: '📝 Notes' })).toBeVisible();
    await expect(page.getByRole('link', { name: '🚀 Actions' })).toBeVisible();
    await expect(page.getByRole('link', { name: '⭐️ Bookmarks' })).toBeVisible();
    await expect(page.locator('a[href="/api-docs"]')).toBeVisible();
    await expect(page.locator('a[href="/settings"]')).toBeVisible();
    await expect(page.locator('a[href="/logout"]')).toBeVisible();

    await page.getByRole('link', { name: '🚀 Actions' }).click();
    await expect(page).toHaveURL('/actions');

    await page.locator('summary').click();
    await page.getByRole('link', { name: '⭐️ Bookmarks' }).click();
    await expect(page).toHaveURL('/bookmarks');

    await page.locator('summary').click();
    await page.getByRole('link', { name: '📝 Notes' }).click();
    await expect(page).toHaveURL('/notes');

    await page.locator('summary').click();
    await page.locator('a[href="/settings"]').click();
    await expect(page).toHaveURL('/settings/account');
});
