import { Hono } from 'hono';
import { csrf } from 'hono/csrf';
import type { AppContext } from '../context.ts';
import { createAuthRoutes } from './auth/index.ts';
import { createHealthRoutes } from './health/index.ts';
import { apiErrorHandler, requestLogger } from './middleware.ts';
import { createSiteRoutes } from './site/index.ts';

export function createApi(context: AppContext) {
    const checkOrigin = csrf();
    return new Hono()
        .use(requestLogger(context.logger))
        .onError(apiErrorHandler(context.logger))
        .use((c, next) => (c.req.header('Authorization') ? next() : checkOrigin(c, next)))
        .route('/health', createHealthRoutes(context))
        .route('/site', createSiteRoutes(context))
        .route('/auth', createAuthRoutes(context));
}
