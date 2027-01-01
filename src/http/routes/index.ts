import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import type { AppContext } from '../context.ts';
import { createAccountRoutes } from './account/index.ts';
import { createActionsRoutes } from './actions/index.ts';
import { createApiKeysRoutes } from './api-keys/index.ts';
import { createAuthRoutes } from './auth/index.ts';
import { createBookmarksRoutes } from './bookmarks/index.ts';
import { createCommandRoutes } from './command/index.ts';
import { createDataRoutes } from './data/index.ts';
import { createHealthRoutes } from './health/index.ts';
import { apiErrorHandler, rejectApiKeys, requestLogger, requireUser } from './middleware.ts';
import { createNotesRoutes } from './notes/index.ts';
import { createPreviewsRoutes } from './previews/index.ts';
import { createRemindersRoutes } from './reminders/index.ts';
import { createSiteRoutes } from './site/index.ts';
import { createTabsRoutes } from './tabs/index.ts';

export function createApi(context: AppContext) {
    const checkOrigin = csrf();
    return new Hono()
        .use(requestLogger(context.logger))
        .onError(apiErrorHandler(context.logger))
        .use((c, next) => (c.req.header('Authorization') ? next() : checkOrigin(c, next)))
        .route('/health', createHealthRoutes(context))
        .route('/site', createSiteRoutes(context))
        .route('/auth', createAuthRoutes(context))
        .route('/command', createCommandRoutes(context))
        .use(requireUser(context.auth, context.secureCookies))
        .route('/actions', createActionsRoutes(context))
        .route('/bookmarks', createBookmarksRoutes(context))
        .route('/notes', createNotesRoutes(context))
        .route('/previews', createPreviewsRoutes(context))
        .route('/reminders', createRemindersRoutes(context))
        .route('/tabs', createTabsRoutes(context))
        .use('/account/*', rejectApiKeys)
        .use('/api-keys/*', rejectApiKeys)
        .route('/account', createAccountRoutes(context))
        .route('/account', createDataRoutes(context))
        .route('/api-keys', createApiKeysRoutes(context));
}
