import { Hono } from 'hono';
import type { AppContext } from '../context.ts';
import { createHealthRoutes } from './health/index.ts';
import { apiErrorHandler, requestLogger } from './middleware.ts';

export function createApi(context: AppContext) {
    return new Hono()
        .use(requestLogger(context.logger))
        .onError(apiErrorHandler(context.logger))
        .route('/health', createHealthRoutes(context));
}
