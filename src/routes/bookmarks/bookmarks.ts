import type { Request, Response } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import type { DeleteIdsBody } from '../../utils/request.js';
import type { AppContext } from '../../type.js';

type BookmarkFormBody = {
    url?: string;
    title?: string;
    pinned?: string | boolean;
    hidden?: string | boolean;
};

type ShowHiddenBody = {
    showHidden?: string;
};

type BookmarkTabBody = {
    tab_id?: string;
};

export function createBookmarksRouter(ctx: AppContext) {
    const router = ctx.libs.express.Router();

    /**
     * A bookmark
     * @typedef {object} Bookmark
     * @property {number} id - bookmark id
     * @property {string} url.required - bookmark url
     * @property {string} title.required - bookmark title
     * @property {string} description - bookmark description
     * @property {string} created_at - creation timestamp
     * @property {string} updated_at - last update timestamp
     */

    /**
     *
     * GET /api/bookmarks
     *
     * @tags Bookmarks
     * @summary get bookmarks
     *
     * @security BearerAuth
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     *
     */
    router.get('/api/bookmarks', ctx.middleware.authentication, getBookmarksHandler);
    router.get('/bookmarks', ctx.middleware.authentication, getBookmarksHandler);

    async function getBookmarksHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);

        const { perPage, page, search, sortKey, direction } =
            ctx.utils.request.extractPaginationParams(req, 'bookmarks');

        const { canViewHidden, hasVerifiedPassword } = ctx.utils.request.canViewHiddenItems(
            req,
            user,
        );

        const { data, pagination } = await ctx.models.bookmarks.all({
            user,
            perPage,
            page,
            search,
            sortKey,
            direction,
            excludeHidden: !canViewHidden,
        });

        ctx.utils.html.applyHighlighting(data, ['title', 'url'], search);

        if (ctx.utils.request.isApiRequest(req)) {
            res.json({ data, pagination, search, sortKey, direction });

            return;
        }

        return res.render('bookmarks/bookmarks-index.html', {
            user: req.session?.user,
            title: 'Bookmarks',
            path: '/bookmarks',
            layout: '_layouts/auth.html',
            data,
            search,
            pagination,
            sortKey,
            direction,
            showHidden: canViewHidden,
            hiddenItemsVerified: hasVerifiedPassword,
        });
    }

    router.get(
        '/bookmarks/create',
        ctx.middleware.authentication,
        async (_req: Request, res: Response) => {
            return res.render('bookmarks/bookmarks-new.html', {
                title: 'Bookmarks / New',
                path: '/bookmarks/create',
                layout: '_layouts/auth.html',
            });
        },
    );

    router.get(
        '/bookmarks/export',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const userId = req.session.user?.id;

            if (!userId) {
                throw new ctx.errors.NotFoundError('User not found');
            }

            const bookmarksData = await ctx.db
                .select('url', 'title', ctx.db.raw("strftime('%s', created_at) as add_date"))
                .from('bookmarks')
                .where({ user_id: userId });

            if (!bookmarksData.length) {
                req.flash('info', 'no bookmarks to export yet.');

                return res.redirect('/bookmarks');
            }

            const htmlExport = await ctx.utils.util.generateBookmarkHtmlExport(userId);

            res.setHeader(
                'Content-Disposition',
                `attachment; filename=bookmarks-${ctx.libs.dayjs().format('YYYY-MM-DD')}.html`,
            )
                .setHeader('Content-Type', 'text/html; charset=UTF-8')
                .send(htmlExport);
        },
    );

    router.get(
        '/bookmarks/:id/edit',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const bookmark = await ctx.models.bookmarks.read(
                Number(req.params.id),
                ctx.utils.request.requireUser(req.user).id,
            );

            if (!bookmark) {
                throw new ctx.errors.NotFoundError('Bookmark not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, bookmark, 'bookmark');

            return res.render('bookmarks/bookmarks-edit.html', {
                title: 'Bookmarks / Edit',
                path: '/bookmarks/edit',
                layout: '_layouts/auth.html',
                bookmark,
            });
        },
    );

    router.get(
        '/bookmarks/:id/tabs/create',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const id = Number.parseInt(String(req.params.id ?? ''));

            const bookmark = await ctx
                .db('bookmarks')
                .where({
                    id,
                    user_id: req.session.user?.id,
                })
                .first();

            if (!bookmark) {
                throw new ctx.errors.NotFoundError('Bookmark not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, bookmark, 'bookmark');

            const tabs = await ctx.db('tabs').where({ user_id: req.session.user?.id });

            return res.render('bookmarks/bookmarks-tabs-new.html', {
                title: `Bookmarks / ${id} / Tabs / Create`,
                path: `/bookmarks/${id}/tabs/create`,
                layout: '_layouts/auth.html',
                bookmark,
                tabs,
            });
        },
    );

    router.get(
        '/bookmarks/:id/actions/create',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const bookmark = await ctx
                .db('bookmarks')
                .where({
                    id: Number.parseInt(String(req.params.id ?? '')),
                    user_id: req.session.user?.id ?? 0,
                })
                .first();

            if (!bookmark) {
                throw new ctx.errors.NotFoundError('Bookmark not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, bookmark, 'bookmark');

            return res.render('bookmarks/bookmarks-actions-new.html', {
                title: `Bookmarks / ${String(req.params.id)} / Actions / Create`,
                path: `/bookmarks/${String(req.params.id)}/actions/create`,
                layout: '_layouts/auth.html',
                bookmark,
            });
        },
    );

    /**
     *
     * POST /api/bookmarks
     *
     * @tags Bookmarks
     * @summary create a bookmark
     *
     * @security BearerAuth
     *
     * @param {Bookmark} request.body.required - bookmark info
     *
     * @return {object} 201 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     *
     */
    router.post('/api/bookmarks', ctx.middleware.authentication, postBookmarkHandler);
    router.post('/bookmarks', ctx.middleware.authentication, postBookmarkHandler);

    async function postBookmarkHandler(
        req: Request<ParamsDictionary, Response, BookmarkFormBody>,
        res: Response,
    ) {
        const { url, title, pinned, hidden } = req.body;

        if (!url) {
            throw new ctx.errors.ValidationError({ url: 'URL is required' });
        }

        if (!ctx.utils.validation.isValidUrl(url)) {
            throw new ctx.errors.ValidationError({ url: 'Invalid URL format' });
        }

        if (!ctx.utils.validation.formFlag.safeParse(pinned).success) {
            throw new ctx.errors.ValidationError({
                pinned: 'Pinned must be a boolean or checkbox value',
            });
        }

        if (!ctx.utils.validation.formFlag.safeParse(hidden).success) {
            throw new ctx.errors.ValidationError({
                hidden: 'Hidden must be a boolean or checkbox value',
            });
        }

        const user = ctx.utils.request.requireUser(req.user);

        if (hidden === 'on' || hidden === true) {
            const dbUser = await ctx.db('users').where({ id: user.id }).first();

            if (!dbUser?.hidden_items_password) {
                throw new ctx.errors.ValidationError({
                    hidden: 'You must set a global password in settings before hiding items',
                });
            }
        }

        const existingBookmark = await ctx.utils.util.checkDuplicateBookmarkUrl(
            user.id,
            url,
            title || '',
        );

        if (existingBookmark) {
            throw new ctx.errors.ValidationError({
                url: `URL already bookmarked as "${existingBookmark.title}". Please use a different URL or update the existing bookmark.`,
            });
        }

        void Promise.resolve().then(async () => {
            try {
                await ctx.utils.util.insertBookmark({
                    url,
                    userId: ctx.utils.request.requireUser(req.user).id,
                    title,
                    pinned: pinned === 'on' || pinned === true,
                    hidden: hidden === 'on' || hidden === true,
                    req,
                });
            } catch (error) {
                ctx.logger.error('Background bookmark insertion failed', { error, url, title });
            }
        });

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(201).json({ message: `Bookmark ${title} created successfully!` });

            return;
        }

        req.flash('success', `Bookmark ${title} created successfully!`);

        return res.redirect('/bookmarks');
    }

    /**
     *
     * PATCH /api/bookmarks/{id}
     *
     * @tags Bookmarks
     * @summary update a bookmark
     *
     * @security BearerAuth
     *
     * @param {number} id.path.required - bookmark id
     * @param {Bookmark} request.body.required - bookmark info
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.patch('/api/bookmarks/:id', ctx.middleware.authentication, updateBookmarkHandler);
    router.post('/bookmarks/:id/update', ctx.middleware.authentication, updateBookmarkHandler);

    async function updateBookmarkHandler(
        req: Request<ParamsDictionary, Response, BookmarkFormBody>,
        res: Response,
    ) {
        const { url, title, pinned, hidden } = req.body;

        if (!title) {
            throw new ctx.errors.ValidationError({ title: 'Title is required' });
        }

        if (!url) {
            throw new ctx.errors.ValidationError({ url: 'URL is required' });
        }

        if (!ctx.utils.validation.isValidUrl(url)) {
            throw new ctx.errors.ValidationError({ url: 'Invalid URL format' });
        }

        if (!ctx.utils.validation.formFlag.safeParse(pinned).success) {
            throw new ctx.errors.ValidationError({
                pinned: 'Pinned must be a boolean or checkbox value',
            });
        }

        if (!ctx.utils.validation.formFlag.safeParse(hidden).success) {
            throw new ctx.errors.ValidationError({
                hidden: 'Hidden must be a boolean or checkbox value',
            });
        }

        const user = ctx.utils.request.requireUser(req.user);
        const bookmarkId = Number(req.params.id);

        if (hidden === 'on' || hidden === true) {
            const dbUser = await ctx.db('users').where({ id: user.id }).first();

            if (!dbUser?.hidden_items_password) {
                throw new ctx.errors.ValidationError({
                    hidden: 'You must set a global password in settings before hiding items',
                });
            }
        }

        const currentBookmark = await ctx.models.bookmarks.read(bookmarkId, user.id);

        if (!currentBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        ctx.utils.request.assertCanAccessHiddenItem(req, currentBookmark, 'bookmark');

        const updatedBookmark = await ctx.models.bookmarks.update(bookmarkId, user.id, {
            url,
            title,
            pinned: pinned === 'on' || pinned === true,
            hidden: hidden === 'on' || hidden === true,
        });

        if (!updatedBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `Bookmark ${updatedBookmark.title} updated successfully!`,
                data: updatedBookmark,
            });

            return;
        }

        req.flash('success', `Bookmark ${updatedBookmark.title} updated successfully!`);

        if (updatedBookmark.hidden && !currentBookmark.hidden) {
            req.flash('success', 'Bookmark hidden successfully');

            return res.redirect('/bookmarks');
        }

        return res.redirect('/bookmarks');
    }

    /**
     *
     * DELETE /api/bookmarks/{id}
     *
     * @tags Bookmarks
     * @summary delete a bookmark
     *
     * @security BearerAuth
     *
     * @param {number} id.path.required - bookmark id
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.delete('/api/bookmarks/:id', ctx.middleware.authentication, deleteBookmarkHandler);
    router.post('/api/bookmarks/delete', ctx.middleware.authentication, deleteBookmarkHandler);
    router.post('/bookmarks/:id/delete', ctx.middleware.authentication, deleteBookmarkHandler);
    router.post('/bookmarks/delete', ctx.middleware.authentication, deleteBookmarkHandler);

    async function deleteBookmarkHandler(
        req: Request<ParamsDictionary, unknown, DeleteIdsBody>,
        res: Response,
    ) {
        const user = ctx.utils.request.requireUser(req.user);
        const bookmarkIds = ctx.utils.request.extractIdsForDelete(req);
        const deletedCount = await ctx.models.bookmarks.delete(bookmarkIds, user.id);

        if (!deletedCount) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `${deletedCount} bookmark${deletedCount !== 1 ? 's' : ''} deleted successfully`,
                data: { deletedCount },
            });

            return;
        }

        req.flash(
            'success',
            `${deletedCount} bookmark${deletedCount !== 1 ? 's' : ''} deleted successfully`,
        );

        return res.redirect('/bookmarks');
    }

    /**
     * POST /api/bookmarks/{id}/pin
     *
     * @tags Bookmarks
     * @summary Toggle pin status of a bookmark
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - bookmark id
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.post('/bookmarks/:id/pin', ctx.middleware.authentication, toggleBookmarkPinHandler);
    router.post('/api/bookmarks/:id/pin', ctx.middleware.authentication, toggleBookmarkPinHandler);

    async function toggleBookmarkPinHandler(req: Request, res: Response) {
        const user = ctx.utils.request.requireUser(req.user);
        const bookmarkId = Number.parseInt(String(req.params.id ?? ''));

        const currentBookmark = await ctx.models.bookmarks.read(bookmarkId, user.id);

        if (!currentBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        ctx.utils.request.assertCanAccessHiddenItem(req, currentBookmark, 'bookmark');

        const updatedBookmark = await ctx.models.bookmarks.update(bookmarkId, user.id, {
            pinned: !currentBookmark.pinned,
        });

        if (!updatedBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `Bookmark ${updatedBookmark.pinned ? 'pinned' : 'unpinned'} successfully`,
                data: updatedBookmark,
            });

            return;
        }

        req.flash(
            'success',
            `Bookmark ${updatedBookmark.pinned ? 'pinned' : 'unpinned'} successfully`,
        );

        return res.redirect('/bookmarks');
    }

    /**
     * POST /api/bookmarks/{id}/hide
     *
     * @tags Bookmarks
     * @summary Toggle hidden status of a bookmark
     *
     * @security BearerAuth
     *
     * @param {string} id.path.required - bookmark id
     *
     * @return {object} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.post('/bookmarks/:id/hide', ctx.middleware.authentication, toggleBookmarkHideHandler);
    router.post(
        '/api/bookmarks/:id/hide',
        ctx.middleware.authentication,
        toggleBookmarkHideHandler,
    );

    async function toggleBookmarkHideHandler(
        req: Request<ParamsDictionary, Response, ShowHiddenBody>,
        res: Response,
    ) {
        const user = ctx.utils.request.requireUser(req.user);
        const bookmarkId = Number.parseInt(String(req.params.id ?? ''));

        const dbUser = await ctx.db('users').where({ id: user.id }).first();

        if (!dbUser?.hidden_items_password) {
            throw new ctx.errors.ValidationError({
                hidden: 'You must set a global password in settings before hiding items',
            });
        }

        const currentBookmark = await ctx.models.bookmarks.read(bookmarkId, user.id);

        if (!currentBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        ctx.utils.request.assertCanAccessHiddenItem(req, currentBookmark, 'bookmark');

        const updatedBookmark = await ctx.models.bookmarks.update(bookmarkId, user.id, {
            hidden: !currentBookmark.hidden,
        });

        if (!updatedBookmark) {
            throw new ctx.errors.NotFoundError('Bookmark not found');
        }

        if (ctx.utils.request.isApiRequest(req)) {
            res.status(200).json({
                message: `Bookmark ${updatedBookmark.hidden ? 'hidden' : 'unhidden'} successfully`,
                data: updatedBookmark,
            });

            return;
        }

        req.flash(
            'success',
            `Bookmark ${updatedBookmark.hidden ? 'hidden' : 'unhidden'} successfully`,
        );
        const showHidden = req.body.showHidden === 'true';

        return res.redirect('/bookmarks' + (showHidden ? '?hidden=true' : ''));
    }

    /**
     *
     * GET /api/bookmarks/{id}
     *
     * @tags Bookmarks
     * @summary get a specific bookmark
     *
     * @security BearerAuth
     *
     * @param {number} id.path.required - bookmark id
     *
     * @return {Bookmark} 200 - success response - application/json
     * @return {object} 400 - Bad request response - application/json
     * @return {object} 404 - Not found response - application/json
     *
     */
    router.get(
        '/api/bookmarks/:id',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);

            const bookmark = await ctx.models.bookmarks.read(
                Number.parseInt(String(req.params.id ?? '')),
                user.id,
            );

            if (!bookmark) {
                throw new ctx.errors.NotFoundError('Bookmark not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, bookmark, 'bookmark');

            res.status(200).json({
                message: 'Bookmark retrieved successfully',
                data: bookmark,
            });
        },
    );

    router.post(
        '/bookmarks/:id/tabs',
        ctx.middleware.authentication,
        async (req: Request<ParamsDictionary, Response, BookmarkTabBody>, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);
            const tab_id = Number.parseInt(String(req.body.tab_id ?? ''));
            const id = Number.parseInt(String(req.params.id ?? ''));

            const item = await ctx.models.bookmarks.read(id, user.id);

            if (!item) {
                throw new ctx.errors.NotFoundError('Item not found');
            }

            ctx.utils.request.assertCanAccessHiddenItem(req, item, 'bookmark');

            await ctx.utils.util.addToTabs(user.id, tab_id, 'bookmarks', id);

            if (ctx.utils.request.isApiRequest(req)) {
                res.status(201).json({ message: 'Tab added successfully' });

                return;
            }

            req.flash('success', 'Tab added!');

            return res.redirect('/bookmarks');
        },
    );

    const activePrefetches = new Set<number>();

    router.post(
        '/bookmarks/prefetch',
        ctx.middleware.authentication,
        async (req: Request, res: Response) => {
            const user = ctx.utils.request.requireUser(req.user);

            if (activePrefetches.has(user.id)) {
                req.flash('info', 'Screenshot caching already in progress...');

                return res.redirect('/bookmarks');
            }

            const bookmarks = await ctx
                .db('bookmarks')
                .select('url')
                .where({ user_id: user.id })
                .limit(500);

            const urls = bookmarks.map((b: { url: string }) => b.url).filter(Boolean);

            if (urls.length === 0) {
                req.flash('info', 'No URLs to cache');

                return res.redirect('/bookmarks');
            }

            activePrefetches.add(user.id);

            void ctx.utils.util
                .prefetchScreenshots(urls)
                .finally(() => activePrefetches.delete(user.id));

            req.flash('success', `Caching ${urls.length} preview images in background...`);

            return res.redirect('/bookmarks');
        },
    );

    return router;
}
