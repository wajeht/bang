import { bangs } from '../../db/bang.js';
import type { Request, Response } from 'express';
import type { AppContext, BangWithLowercase } from '../../type.js';

export function createGeneralRouter(ctx: AppContext) {
    const activeBangsPrefetch = new Set<string>();

    const defaultCatalogRows = { html: '' };

    const bangsArray = Object.values(bangs);

    const bangsWithLowercase: Array<BangWithLowercase> = bangsArray.map((bang) => ({
        ...bang,
        _tLower: bang.t.toLowerCase(),
        _sLower: bang.s.toLowerCase(),
        _dLower: bang.d.toLowerCase(),
    }));

    const sortKeySchema = ctx.libs.z.enum(['t', 's', 'd', 'c', 'sc', 'r', 'u']).catch('t');
    // The built-in catalog is immutable. Only seven columns and two directions can be cached.
    const browseOrders = new Map<string, Array<BangWithLowercase>>();

    const router = ctx.libs.express.Router();

    router.get('/healthz', async (req: Request, res: Response) => {
        await ctx.db.raw('SELECT 1');

        if (ctx.utils.request.expectsJson(req)) {
            res.status(200).json({ status: 'ok', database: 'connected' });

            return;
        }

        res.setHeader('Content-Type', 'text/html').status(200).send('<p>ok</p>');

        return;
    });

    router.get(
        '/metrics',
        ctx.middleware.authentication,
        ctx.middleware.adminOnly,
        async (_req: Request, res: Response) => {
            const mem = process.memoryUsage();
            const cpuUsage = process.cpuUsage();

            res.json({
                memory: {
                    rss: `${Math.round(mem.rss / 1024 / 1024)} MB`, // Total memory allocated
                    heapTotal: `${Math.round(mem.heapTotal / 1024 / 1024)} MB`, // V8 heap size
                    heapUsed: `${Math.round(mem.heapUsed / 1024 / 1024)} MB`, // V8 heap used
                    external: `${Math.round(mem.external / 1024 / 1024)} MB`, // C++ objects
                    arrayBuffers: `${Math.round((mem.arrayBuffers || 0) / 1024 / 1024)} MB`,
                },
                cpu: {
                    user: `${Math.round(cpuUsage.user / 1000)} ms`, // CPU time in user mode
                    system: `${Math.round(cpuUsage.system / 1000)} ms`, // CPU time in kernel mode
                },
                process: {
                    uptime: `${Math.round(process.uptime())} seconds`,
                    pid: process.pid,
                    nodeVersion: process.version,
                    platform: process.platform,
                    arch: process.arch,
                },
                env: ctx.config.app.env,
            });
        },
    );

    router.get('/', async (req: Request, res: Response<unknown, { searchQuery?: string }>) => {
        const query: string | undefined =
            res.locals.searchQuery ?? ctx.utils.search.getSearchQuery(req);

        if (!query) {
            return res.render('general/home.html', {
                path: '/',
                title: 'Search',
            });
        }

        await ctx.utils.search.search({ res, req, query });
    });

    router.get('/about', async (_req: Request, res: Response) => {
        return res.render('general/about.html', {
            path: '/about',
            title: 'About',
        });
    });

    router.get('/privacy-policy', async (_req: Request, res: Response) => {
        return res.render('general/privacy-policy.html', {
            path: '/privacy-policy',
            title: 'Privacy Policy',
        });
    });

    router.get('/terms-of-service', async (_req: Request, res: Response) => {
        return res.render('general/terms-of-service.html', {
            path: '/terms-of-service',
            title: 'Terms of Service',
        });
    });

    router.get('/bangs', async (req: Request, res: Response) => {
        const {
            search: searchTermRaw = '',
            sort_key = 't',
            direction = 'asc',
            page = 1,
            per_page = 100,
        } = req.query;

        const searchTerm = ctx.utils.request.queryString.parse(searchTermRaw);
        const searchStr = searchTerm.toLowerCase();
        const sortKey = sortKeySchema.parse(sort_key);
        const multiplier = direction === 'asc' ? 1 : -1;
        const order = `${sortKey}:${multiplier}`;
        let sortedBangs = searchStr ? undefined : browseOrders.get(order);

        if (!sortedBangs) {
            sortedBangs = searchStr
                ? bangsWithLowercase.filter(
                      (bang) =>
                          bang._tLower.includes(searchStr) ||
                          bang._sLower.includes(searchStr) ||
                          bang._dLower.includes(searchStr),
                  )
                : [...bangsWithLowercase];
            sortedBangs.sort((a, b) => {
                const left = a[sortKey];
                const right = b[sortKey];

                if (left == null || right == null) {
                    return 0;
                }

                if (left < right) {
                    return -multiplier;
                }

                if (left > right) {
                    return multiplier;
                }

                return 0;
            });

            if (!searchStr) {
                browseOrders.set(order, sortedBangs);
            }
        }

        const { data, ...pagination } = ctx.utils.util.paginate(sortedBangs, {
            page: Number(page),
            perPage: Number(per_page),
            total: sortedBangs.length,
        });

        const highlightedData = searchStr
            ? ctx.utils.html.applyHighlighting(
                  data.map((bang) => ({ ...bang })),
                  ['c', 'd', 's', 'sc', 't', 'u'],
                  searchTerm,
              )
            : data;

        const useCachedRows =
            ctx.config.app.env === 'production' &&
            !searchStr &&
            sortKey === 't' &&
            direction === 'asc' &&
            pagination.currentPage === 1 &&
            pagination.perPage === 100;

        return res.render('general/bangs-index.html', {
            layout: '_layouts/auth.html',
            user: req.session.user,
            path: req.path,
            data: highlightedData,
            cachedRows: useCachedRows ? defaultCatalogRows : undefined,
            pagination,
            search: searchTerm,
            sortKey: sort_key,
            direction,
        });
    });

    router.post(
        '/bangs/prefetch',
        ctx.middleware.authentication,
        ctx.middleware.adminOnly,
        async (req: Request, res: Response) => {
            const adminId = 'admin';

            if (activeBangsPrefetch.has(adminId)) {
                req.flash('info', 'Screenshot caching already in progress...');

                return res.redirect('/bangs');
            }

            activeBangsPrefetch.add(adminId);

            try {
                const urls: Array<string> = [];
                const len = bangsArray.length;

                for (let i = 0; i < len; i++) {
                    const bang = bangsArray[i];

                    if (!bang) {
                        continue;
                    }

                    const url = bang.u.replace('{{{s}}}', '');

                    if (url && url.startsWith('http')) {
                        urls.push(url);
                    }
                }

                if (urls.length === 0) {
                    req.flash('info', 'No URLs to prefetch');

                    return res.redirect('/bangs');
                }

                await ctx.utils.util.prefetchScreenshots(urls, {
                    delayBetweenBatchesMs: 2000,
                });

                req.flash('success', `Cached ${urls.length} screenshots successfully`);
            } catch (error) {
                ctx.logger.error('Bangs prefetch failed', { error });
                req.flash('error', 'Failed to cache screenshots');
            } finally {
                activeBangsPrefetch.delete(adminId);
            }

            return res.redirect('/bangs');
        },
    );

    /**
     * GET /api/collections
     *
     * @tags Collections
     * @summary Get all user collections (actions, bookmarks, and notes)
     *
     * @security BearerAuth
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     */
    router.get(
        '/api/collections',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);
            const actionsParams = ctx.utils.request.extractPaginationParams(req, 'actions');
            const bookmarksParams = ctx.utils.request.extractPaginationParams(req, 'bookmarks');
            const notesParams = ctx.utils.request.extractPaginationParams(req, 'notes');
            const tabsParams = ctx.utils.request.extractPaginationParams(req, 'tabs');
            const remindersParams = ctx.utils.request.extractPaginationParams(req, 'reminders');

            const [actionsResult, bookmarksResult, notesResult, tabsResult, remindersResult] =
                await Promise.all([
                    ctx.models.actions.all({
                        user,
                        ...actionsParams,
                        excludeHidden: true,
                    }),
                    ctx.models.bookmarks.all({
                        user,
                        ...bookmarksParams,
                        excludeHidden: true,
                    }),
                    ctx.models.notes.all({
                        user,
                        ...notesParams,
                        excludeHidden: true,
                    }),
                    ctx.models.tabs.all({
                        user,
                        ...tabsParams,
                    }),
                    ctx.models.reminders.all({
                        user,
                        ...remindersParams,
                    }),
                ]);

            res.set({
                'Cache-Control': 'private, max-age=60, stale-while-revalidate=300',

                // Keep cached autocomplete responses separate across credentials and encodings.
                Vary: 'Accept-Encoding, Cookie, Authorization',
            });

            res.json({
                actions: actionsResult,
                bookmarks: bookmarksResult,
                notes: notesResult,
                tabs: tabsResult,
                reminders: remindersResult,
                search: actionsParams.search,
                sortKey: actionsParams.sortKey,
                direction: actionsParams.direction,
            });

            return;
        },
    );

    return router;
}
