import type { Request, Response } from 'express';
import type { AppContext } from '../../type.js';

export function createSearchRouter(ctx: AppContext) {
    const router = ctx.libs.express.Router();
    const NOTE_PREVIEW_LENGTH = 100;

    const querySchema = ctx.libs.z.string().catch('');

    const searchTypeSchema = ctx.libs.z.string().catch('global');

    router.post('/search', async (req: Request, res: Response) => {
        await ctx.utils.search.search({ res, req });
    });

    router.get('/search', ctx.middleware.authentication, async (req: Request, res: Response) => {
        const user = ctx.utils.request.requireUser(req.user);
        const searchQuery = querySchema.parse(req.query.q).trim();
        const searchType = searchTypeSchema.parse(req.query.type);

        if (!searchQuery) {
            return res.render('search/search-results.html', {
                user: req.session?.user,
                title: 'Global Search',
                path: '/search',
                layout: '_layouts/auth.html',
                searchQuery: '',
                searchType,
                results: {
                    bookmarks: { data: [], pagination: {} },
                    actions: { data: [], pagination: {} },
                    notes: { data: [], pagination: {} },
                    tabs: [],
                    reminders: { data: [], pagination: {} },
                },
            });
        }

        if (searchType !== 'global') {
            return res.render('search/search-results.html', {
                user: req.session?.user,
                title: 'Global Search',
                path: '/search',
                layout: '_layouts/auth.html',
                searchQuery,
                searchType,
                results: {
                    bookmarks: { data: [], pagination: {} },
                    actions: { data: [], pagination: {} },
                    notes: { data: [], pagination: {} },
                    tabs: [],
                    reminders: { data: [], pagination: {} },
                },
            });
        }

        const isApi = ctx.utils.request.isApiRequest(req);
        // Include matches that cross the preview boundary, with up to four bytes per character.
        const notePreviewBytes = isApi ? undefined : (NOTE_PREVIEW_LENGTH + searchQuery.length) * 4;

        const [bookmarksResult, actionsResult, notesResult, tabsResult, remindersResult] =
            await Promise.all([
                ctx.models.bookmarks.all({
                    user,
                    perPage: 999999,
                    page: 1,
                    search: searchQuery,
                    sortKey: 'created_at',
                    direction: 'desc',
                    excludeHidden: true,
                    isLengthAware: false,
                }),

                ctx.models.actions.all({
                    user,
                    perPage: 999999,
                    page: 1,
                    search: searchQuery,
                    sortKey: 'created_at',
                    direction: 'desc',
                    excludeHidden: true,
                    isLengthAware: false,
                }),

                ctx.models.notes.all({
                    user,
                    perPage: 999999,
                    page: 1,
                    search: searchQuery,
                    sortKey: 'created_at',
                    direction: 'desc',
                    excludeHidden: true,
                    isLengthAware: false,
                    contentPreviewBytes: notePreviewBytes,
                }),

                ctx.models.tabs.all({
                    user,
                    perPage: 999999,
                    page: 1,
                    search: searchQuery,
                    sortKey: 'created_at',
                    direction: 'desc',
                    isLengthAware: false,
                    includeItems: isApi,
                    includeItemCount: true,
                }),

                ctx.models.reminders.all({
                    user,
                    perPage: 999999,
                    page: 1,
                    search: searchQuery,
                    sortKey: 'created_at',
                    direction: 'desc',
                    isLengthAware: false,
                }),
            ]);

        ctx.utils.html.applyHighlighting(bookmarksResult.data, ['title', 'url'], searchQuery);
        ctx.utils.html.applyHighlighting(
            actionsResult.data,
            ['name', 'trigger', 'url'],
            searchQuery,
        );
        ctx.utils.html.applyHighlighting(remindersResult.data, ['title', 'content'], searchQuery);

        ctx.utils.html.applyHighlighting(tabsResult.data, ['title', 'trigger'], searchQuery);

        if (isApi) {
            await ctx.utils.html.applyHighlightingWithYields(
                notesResult.data,
                ['title', 'content'],
                searchQuery,
            );

            for (const tab of tabsResult.data) {
                if (tab.items) {
                    ctx.utils.html.applyHighlighting(tab.items, ['title', 'url'], searchQuery);
                }
            }

            res.json({
                searchQuery,
                searchType,
                results: {
                    bookmarks: bookmarksResult,
                    actions: actionsResult,
                    notes: notesResult,
                    tabs: tabsResult.data || [],
                    reminders: remindersResult,
                },
            });

            return;
        }

        ctx.utils.html.applyHighlighting(notesResult.data, ['title', 'content'], searchQuery);

        return res.render('search/search-results.html', {
            user: req.session?.user,
            title: 'Global Search',
            path: '/search',
            layout: '_layouts/auth.html',
            searchQuery,
            searchType,
            notePreviewLength: NOTE_PREVIEW_LENGTH,
            results: {
                bookmarks: bookmarksResult,
                actions: actionsResult,
                notes: notesResult,
                tabs: tabsResult.data || [],
                reminders: remindersResult,
            },
        });
    });

    return router;
}
