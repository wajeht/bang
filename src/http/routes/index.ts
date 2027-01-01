import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import type { AppContext } from '../context.ts';
import { createAccountRoutes } from './account/index.ts';
import { createActionsRoutes } from './actions/index.ts';
import { createApiKeysRoutes } from './api-keys/index.ts';
import { createAuthRoutes } from './auth/index.ts';
import { createBangsRoutes } from './bangs/index.ts';
import { createBookmarksRoutes } from './bookmarks/index.ts';
import { createCommandRoutes } from './command/index.ts';
import { createDataRoutes } from './data/index.ts';
import { createHealthRoutes } from './health/index.ts';
import {
    apiErrorHandler,
    rejectApiKeys,
    requestLogger,
    requireAdmin,
    requireUser,
} from './middleware.ts';
import { createNotesRoutes } from './notes/index.ts';
import { createPreviewsRoutes } from './previews/index.ts';
import { createRemindersRoutes } from './reminders/index.ts';
import { createSearchRoutes } from './search/index.ts';
import { createSiteRoutes } from './site/index.ts';
import { createTabsRoutes } from './tabs/index.ts';
import { createUsersRoutes } from './users/index.ts';

export function createApi(context: AppContext) {
    const checkOrigin = csrf();
    return new Hono()
        .use(requestLogger(context.logger))
        .onError(apiErrorHandler(context.logger))
        .use((c, next) => (c.req.header('Authorization') ? next() : checkOrigin(c, next)))
        .route('/health', createHealthRoutes(context))
        .route('/site', createSiteRoutes(context))
        .route('/bangs', createBangsRoutes(context))
        .route('/auth', createAuthRoutes(context))
        .route('/command', createCommandRoutes(context))
        .use(requireUser(context.auth, context.secureCookies))
        .route('/actions', createActionsRoutes(context))
        .route('/bookmarks', createBookmarksRoutes(context))
        .route('/notes', createNotesRoutes(context))
        .route('/previews', createPreviewsRoutes(context))
        .route('/reminders', createRemindersRoutes(context))
        .route('/search', createSearchRoutes(context))
        .route('/tabs', createTabsRoutes(context))
        .use('/account/*', rejectApiKeys)
        .use('/api-keys/*', rejectApiKeys)
        .use('/users/*', rejectApiKeys, requireAdmin)
        .route('/account', createAccountRoutes(context))
        .route('/account', createDataRoutes(context))
        .route('/api-keys', createApiKeysRoutes(context))
        .route('/users', createUsersRoutes(context));
}
