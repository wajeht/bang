import type { ErrorHandler, MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { matchedRoutes, routePath } from 'hono/route';
import type { Logger } from '../logger.ts';

export function requestLogger(logger: Logger): MiddlewareHandler {
    return async (c, next) => {
        c.header('Cache-Control', 'no-store');
        const id = crypto.randomUUID();
        c.header('X-Request-ID', id);
        if (!logger.request) return next();
        await logger.request(id, async () => {
            const start = performance.now();
            await next();
            const elapsedMs = Math.round(performance.now() - start);
            if (c.res.status >= 400 || elapsedMs >= 1000) {
                logger.info('api.request.finished', {
                    method: c.req.method,
                    route:
                        matchedRoutes(c).find((route) => !route.path.includes('*'))?.path ??
                        '/api/*',
                    status: c.res.status,
                    elapsedMs,
                });
            }
        });
    };
}

export function apiErrorHandler(logger: Logger): ErrorHandler {
    return (error, c) => {
        if (error instanceof HTTPException && error.status < 500) {
            return c.json({ error: error.message }, error.status);
        }
        logger.error('api.request.failed', {
            method: c.req.method,
            route: routePath(c),
            type: error.name,
        });
        return c.json({ error: 'Something went wrong. Please try again.' }, 500);
    };
}
