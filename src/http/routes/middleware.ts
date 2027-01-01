import type { Context, ErrorHandler, MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { matchedRoutes, routePath } from 'hono/route';
import type { Alerts } from '../clients/alerts.ts';
import type { Logger } from '../logger.ts';
import { clientAddress } from '../utils/address.ts';
import type { AuthService } from './auth/auth.service.ts';
import { cookiePrefix, loginCookie } from './auth/cookies.ts';
import type { User } from './users/users.repository.ts';

/** What signed-in routes can read from the request. */
export interface UserEnv {
    Variables: {
        user: User;
        /** Hidden items need the password, except for API keys. */
        unlocked: boolean;
        usesApiKey: boolean;
    };
}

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

export function apiErrorHandler(logger: Logger, alerts: Alerts): ErrorHandler<UserEnv> {
    return async (error, c) => {
        if (error instanceof HTTPException && error.status < 500) {
            return c.json({ error: error.message }, error.status);
        }
        logger.error('api.request.failed', {
            method: c.req.method,
            route: routePath(c),
            type: error.name,
        });
        void alerts.send({
            method: c.req.method,
            path: c.req.path,
            error,
            user: c.get('user')?.email,
            ip: clientAddress(c),
            userAgent: c.req.header('User-Agent'),
            referer: c.req.header('Referer'),
            host: c.req.header('Host'),
            query: c.req.query(),
            body: await c.req.json().catch(() => undefined),
        });
        return c.json({ error: 'Something went wrong. Please try again.' }, 500);
    };
}

/** Who is asking, by their API key or login. */
export function findViewer(c: Context, auth: AuthService, secureCookies: boolean) {
    const key = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '')?.[1];
    if (key) {
        const user = auth.findKeyOwner(key);
        return user && { user, unlocked: true, usesApiKey: true };
    }
    const login = auth.findLogin(getCookie(c, loginCookie, cookiePrefix(secureCookies)) ?? '');
    return login && { ...login, usesApiKey: false };
}

export function requireUser(auth: AuthService, secureCookies: boolean): MiddlewareHandler<UserEnv> {
    return async (c, next) => {
        const viewer = findViewer(c, auth, secureCookies);
        if (!viewer) {
            const usesKey = !!c.req.header('Authorization');
            const error = usesKey ? 'This API key doesn’t work.' : 'Log in to continue.';
            return c.json({ error }, 401);
        }
        c.set('user', viewer.user);
        c.set('unlocked', viewer.unlocked);
        c.set('usesApiKey', viewer.usesApiKey);
        await next();
    };
}

/** Keeps a leaked key away from the account itself. */
export const rejectApiKeys: MiddlewareHandler<UserEnv> = async (c, next) => {
    if (c.var.usesApiKey) return c.json({ error: 'API keys can’t do this. Log in instead.' }, 403);
    await next();
};

export const requireAdmin: MiddlewareHandler<UserEnv> = async (c, next) => {
    if (!c.var.user.isAdmin) return c.json({ error: 'Only admins can do this.' }, 403);
    await next();
};
