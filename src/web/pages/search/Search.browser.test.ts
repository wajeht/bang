import { expect, test } from '@playwright/test';
import { signIn } from '../../../test/helpers/browser.ts';

test('a search looks through everything', async ({ page }) => {
    await signIn(page, 'search-all');
    const post = (path: string, data: object) => page.request.post('/api/' + path, { data });
    await post('bookmarks', { title: 'Garden plants', url: 'https://plants.test', pinned: true });
    await post('actions', {
        name: 'Plants',
        trigger: 'plant',
        url: 'https://shop.test',
        type: 'redirect',
    });
    await post('notes', { title: 'Garden', content: 'Water the **plants**' });
    await post('tabs', { title: 'Plant shops', trigger: 'shops' });
    await post('reminders', { title: 'Water plants', schedule: { frequency: 'weekly' } });
    await post('notes', { title: 'Other', content: 'Milk' });

    await page.goto('/?q=!find plants');
    await expect(page).toHaveURL('/search?q=plants');
    for (const name of ['Bookmarks 1', 'Actions 1', 'Notes 1', 'Reminders 1']) {
        await expect(page.getByRole('heading', { name })).toBeVisible();
    }
    await expect(page.getByText('Other')).toHaveCount(0);
    await page.getByRole('link', { name: 'Show Garden plants in its list' }).click();
    await expect(page.getByRole('row', { name: /Garden plants/ })).toHaveAttribute(
        'data-state',
        'selected',
    );

    await page.goto('/search');
    await page.getByRole('textbox', { name: 'Search everything' }).fill('nothing like this');
    await expect(page.getByText('Nothing found for “nothing like this”.')).toBeVisible();
});
