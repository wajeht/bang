import { queryString } from '../../utils/request.js';
import type { Request, Response } from 'express';
import type { AppContext } from '../../type.js';

export function createSearchRouter(ctx: AppContext) {
    const router = ctx.libs.express.Router();
    const searchTypeSchema = ctx.libs.z.string().catch('global');
    const NOTE_PREVIEW_LENGTH = 100;

    router.post('/search', async (req: Request, res: Response) => {
        await ctx.utils.search.search({ res, req });
    });

    router.get('/search', ctx.middleware.authentication, async (req: Request, res: Response) => {
        const user = ctx.utils.request.requireUser(req.user);
        const searchQuery = queryString.parse(req.query.q ?? '').trim();
        const searchType = searchTypeSchema.parse(req.query.type ?? 'global');

        if (!searchQuery || searchType !== 'global') {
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

        const params = {
            user,
            perPage: 999999,
            page: 1,
            search: searchQuery,
            sortKey: 'created_at',
            direction: 'desc' as const,
            isLengthAware: false,
        };

        const visible = { ...params, excludeHidden: true };

        const [bookmarksResult, actionsResult, notesResult, tabsResult, remindersResult] =
            await Promise.all([
                ctx.models.bookmarks.all(visible),
                ctx.models.actions.all(visible),
                ctx.models.notes.all(visible),
                ctx.models.tabs.all(params),
                ctx.models.reminders.all(params),
            ]);

        ctx.utils.html.applyHighlighting(bookmarksResult.data, ['title', 'url'], searchQuery);
        ctx.utils.html.applyHighlighting(
            actionsResult.data,
            ['name', 'trigger', 'url'],
            searchQuery,
        );
        ctx.utils.html.applyHighlighting(notesResult.data, ['title', 'content'], searchQuery);
        ctx.utils.html.applyHighlighting(remindersResult.data, ['title', 'content'], searchQuery);

        ctx.utils.html.applyHighlighting(tabsResult.data, ['title', 'trigger'], searchQuery);

        for (const tab of tabsResult.data) {
            if (tab.items) {
                ctx.utils.html.applyHighlighting(tab.items, ['title', 'url'], searchQuery);
            }
        }

        if (ctx.utils.request.isApiRequest(req)) {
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
