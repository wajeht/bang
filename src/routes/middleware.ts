import type { Request, Response, NextFunction } from 'express';
import type { ParamsDictionary } from 'express-serve-static-core';
import type { z } from 'zod';
import type { LayoutOptions, Settings, User, AppContext } from '../type.js';
import { HttpError, ValidationError } from '../error.js';
import { SqliteSessionStore } from '../db/session-store.js';

type SessionInputBody = Record<string, z.core.util.JSONType>;

type CsrfTokenBody = {
    csrfToken?: string;
};

type CapTokenBody = {
    'cap-token'?: string;
};

export function createRequestLoggerMiddleware(ctx: AppContext) {
    return (req: Request, res: Response, next: NextFunction) => {
        const requestId = ctx.libs.crypto.randomUUID().slice(0, 8);
        const start = Date.now();

        req.logger = ctx.logger.tag('requestId', requestId).tag('method', req.method);

        res.on('finish', () => {
            const duration = Date.now() - start;
            const query = req.query;

            req.logger.info('request', {
                path: req.path,
                query: Object.keys(query).length ? JSON.stringify(query) : undefined,
                status: res.statusCode,
                duration: `${duration}ms`,
                userId: req.user?.id || 'anon',
                ip: req.ip || req.socket.remoteAddress,
                slow: duration >= ctx.config.app.slowRequestMs ? 'true' : undefined,
                ua: req.get('user-agent')?.slice(0, 50),
                ref: req.get('referer')?.slice(0, 100),
            });
        });

        next();
    };
}

export function createNotFoundMiddleware(ctx: AppContext) {
    return (req: Request, _res: Response, _next: NextFunction) => {
        throw new ctx.errors.NotFoundError(
            `Sorry, the ${ctx.utils.request.isApiRequest(req) ? 'resource' : 'page'} you are looking for could not be found.`,
        );
    };
}

export function createErrorMiddleware(ctx: AppContext) {
    return async (
        error: Error,
        req: Request<ParamsDictionary, Response, SessionInputBody>,
        res: Response,
        _next: NextFunction,
    ) => {
        const logger = req.logger || ctx.logger;
        logger.error(`${req.method} ${req.path} - ${error.message}`, {
            error,
            url: req.url,
            userId: req.user?.id || req.session?.user?.id,
        });

        if ('code' in error && error.code === 'EBADCSRFTOKEN') {
            error = new ctx.errors.HttpError(403, error.message, req);
        } else if (!(error instanceof HttpError)) {
            error = new ctx.errors.HttpError(500, error.message, req);
        } else if (error instanceof HttpError && !error.request) {
            error.request = req;
        }

        const httpError =
            error instanceof HttpError
                ? error
                : new ctx.errors.HttpError(500, error.message, req);

        const statusCode = httpError.statusCode || 500;

        const message =
            httpError.message ||
            'The server encountered an internal error or misconfiguration and was unable to complete your request';

        if (ctx.utils.request.isApiRequest(req)) {
            let details: Record<string, string> | string | undefined;

            if (statusCode === 422) {
                details = httpError instanceof ValidationError ? httpError.errors : message;
            }

            res
                .status(statusCode)
                .json({
                    message: statusCode === 422 ? 'Validation errors' : message,
                    details,
                });

            return;
        }

        if (statusCode === 422) {
            if (req.session) {
                if (httpError instanceof ValidationError) {
                    req.session.errors = httpError.errors;
                } else {
                    req.session.errors = { general: message };
                }

                req.session.input = req.body;
            }

            const referer = req.headers?.referer || '/';

            if (req.session && req.session.errors) {
                req.flash('error', Object.values(req.session.errors).join(', '));
            }

            if (req.path === '/login') {
                return res.redirect('/?modal=login');
            }

            return res.redirect(referer);
        }

        if (!res.locals.state) {
            const state = createSetupAppLocals(ctx)(req, res);
            // Load branding for error pages
            state.branding = await ctx.models.settings.getBranding();
        }

        if (res.locals.csrfToken === undefined) {
            res.locals.csrfToken = '';
        }

        if (ctx.config.app.env === 'production') {
            ctx.utils.ntfy.sendErrorNotification(req, error, statusCode);
        } else {
            ctx.logger.info('ntfy error notification suppressed (non-production environment)', {
                error,
                statusCode,
                message,
                stack: error.stack,
            });
        }

        return res.status(statusCode).render('general/error.html', {
            path: req.path,
            title: 'Error',
            statusCode,
            message: ctx.config.app.env !== 'production' ? error.stack : message,
        });
    };
}

export function createAdminOnlyMiddleware(ctx: AppContext) {
    return async (req: Request, _res: Response, next: NextFunction) => {
        try {
            if (!req.user || !req.user.is_admin) {
                throw new ctx.errors.UnauthorizedError('Unauthorized', req);
            }

            if (!req.session?.user || !req.session.user.is_admin) {
                throw new ctx.errors.UnauthorizedError('Unauthorized', req);
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function createHelmetMiddleware(ctx: AppContext) {
    return ctx.libs.helmet({
        contentSecurityPolicy: {
            useDefaults: true,
            directives: {
                ...ctx.libs.helmet.contentSecurityPolicy.getDefaultDirectives(),
                'default-src': ["'self'", ctx.config.app.appUrl],
                'img-src': ["'self'", '*', 'data:'],
                'script-src': [
                    "'self'",
                    "'unsafe-inline'",
                    "'unsafe-eval'", // Cap widget WASM solver + instrumentation (new Function in about:srcdoc)
                    'blob:',
                    ctx.config.app.appUrl,
                    'https://umami.jaw.dev',
                ],
                'script-src-elem': [
                    "'self'",
                    "'unsafe-inline'",
                    'https://cdn.jsdelivr.net',
                    '*.cloudflareinsights.com',
                    'https://umami.jaw.dev',
                ],
                'worker-src': ["'self'", 'blob:'],
                'frame-src': ["'self'"],
                'style-src': ["'self'", "'unsafe-inline'"],

                'connect-src': [
                    "'self'",
                    ctx.config.cap.apiUrl,
                    'https://cdn.jsdelivr.net',
                    '*.cloudflareinsights.com',
                    'https://umami.jaw.dev',
                ],
                'script-src-attr': ["'self'", "'unsafe-inline'"],
                // Search submissions 302-redirect off-site to arbitrary HTTPS
                // destinations (Google, DuckDuckGo, custom bang URLs). form-action is
                // enforced against redirect targets, so 'self' alone blocks search.
                // Scope to https: rather than '*' to still block http:/data:/blob:.
                'form-action': ["'self'", 'https:'],
            },
        },
        referrerPolicy: {
            policy: 'strict-origin-when-cross-origin',
        },
    });
}

export function createSpeculationRulesMiddleware() {
    return (_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Supports-Loading-Mode', 'credentialed-prerender');
        next();
    };
}

export function createSessionMiddleware(ctx: AppContext) {
    return ctx.libs.session({
        secret: ctx.config.session.secret,
        resave: false,
        saveUninitialized: false,
        store: new SqliteSessionStore(ctx.db),
        proxy: ctx.config.app.env === 'production',
        cookie: {
            path: '/',
            domain:
                ctx.config.app.env === 'production' ? `.${ctx.config.session.domain}` : undefined,
            maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
            httpOnly: true,
            sameSite: 'lax',
            secure: ctx.config.app.env === 'production',
        },
    });
}

type CachedStaticLocals = {
    copyRightYear: number;
    version: { style: string | number; script: string | number };
    utils: Pick<
        AppContext['utils']['html'],
        'serializeForScript' | 'nl2br' | 'stripHtmlTags' | 'highlightSearchTerm'
    > &
        Pick<
            AppContext['utils']['util'],
            'truncateString' | 'capitalize' | 'getFaviconUrl' | 'getScreenshotUrl'
        > &
        Pick<AppContext['utils']['validation'], 'isUrlLike'> &
        Pick<AppContext['utils']['date'], 'formatDateInTimezone'>;
};

type AppState = {
    cap_api_endpoint: string;
    env: string;
    user?: User;
    copyRightYear: number;
    input: Record<string, z.core.util.JSONType>;
    errors: Record<string, string>;
    flash: Record<'success' | 'error' | 'info' | 'warning', Array<string>>;
    version: { style: string | number; script: string | number };
    branding?: Awaited<ReturnType<Settings['getBranding']>>;
};

let cachedStaticLocals: CachedStaticLocals | null = null;

function buildCachedStaticLocals(ctx: AppContext): CachedStaticLocals {
    const isProd = ctx.config.app.env === 'production';
    const assetVersions = isProd ? ctx.utils.assets.getAssetVersions() : null;

    return {
        copyRightYear: ctx.libs.dayjs().year(),
        version: {
            style: assetVersions?.style ?? Math.random(),
            script: assetVersions?.script ?? Math.random(),
        },
        utils: {
            serializeForScript: ctx.utils.html.serializeForScript,
            nl2br: ctx.utils.html.nl2br,
            truncateString: ctx.utils.util.truncateString,
            capitalize: ctx.utils.util.capitalize,
            getFaviconUrl: ctx.utils.util.getFaviconUrl,
            getScreenshotUrl: ctx.utils.util.getScreenshotUrl,
            isUrlLike: ctx.utils.validation.isUrlLike,
            stripHtmlTags: ctx.utils.html.stripHtmlTags,
            highlightSearchTerm: ctx.utils.html.highlightSearchTerm,
            formatDateInTimezone: ctx.utils.date.formatDateInTimezone,
        },
    };
}

export function createSetupAppLocals(ctx: AppContext) {
    const staticLocals = (cachedStaticLocals ??= buildCachedStaticLocals(ctx));

    return (req: Request, res: Response): AppState => {
        // Ensure column_preferences is always parsed for session user
        const sessionUser = req.session?.user;

        const userWithParsedPrefs = sessionUser
            ? {
                  ...sessionUser,
                  column_preferences: ctx.utils.util.parseColumnPreferences(
                      sessionUser.column_preferences,
                  ),
              }
            : undefined;

        const state: AppState = {
            cap_api_endpoint: `${ctx.config.cap.apiUrl}/${ctx.config.cap.siteKey}/`,
            env: ctx.config.app.env,
            user: req.user ?? userWithParsedPrefs,
            copyRightYear: staticLocals.copyRightYear,
            input: req.session?.input || {},
            errors: req.session?.errors || {},
            flash: {
                success: req.flash ? req.flash('success') : [],
                error: req.flash ? req.flash('error') : [],
                info: req.flash ? req.flash('info') : [],
                warning: req.flash ? req.flash('warning') : [],
            },
            version: staticLocals.version,
        };

        res.locals.state = state;
        res.locals.utils = staticLocals.utils;

        return state;
    };
}

export function createCsrfMiddleware(ctx: AppContext) {
    const { csrfSynchronisedProtection, generateToken, getTokenFromState } = ctx.libs.csrfSync({
        getTokenFromRequest: (req: Request<ParamsDictionary, Response, CsrfTokenBody>) => {
            if (req.body && req.body.csrfToken) {
                return req.body.csrfToken;
            }

            const header = req.headers['x-csrf-token'];

            if (Array.isArray(header)) {
                return header[0];
            }

            return header || undefined;
        },
        errorConfig: {
            statusCode: 403,
            message: 'Invalid or missing CSRF token. Please refresh the page and try again.',
            code: 'EBADCSRFTOKEN',
        },
    });

    return [
        (req: Request, res: Response, next: NextFunction) => {
            if (req.path.startsWith('/api/')) {
                return next();
            }

            if (ctx.utils.request.extractApiKey(req)) {
                return next();
            }

            // Skip CSRF protection for safe HTTP methods that don't modify data
            if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
                return next();
            }

            csrfSynchronisedProtection(req, res, next);
        },
        (req: Request, res: Response, next: NextFunction) => {
            try {
                const previousToken = getTokenFromState(req);
                res.locals.csrfToken = generateToken(req);

                // Persist newly generated tokens. The session middleware handles subsequent changes.
                if (req.session && previousToken !== res.locals.csrfToken) {
                    req.session.save((err: Error | undefined) => {
                        if (err) {
                            ctx.logger
                                .tag('middleware', 'csrf')
                                .error('Failed to save session after CSRF token generation', {
                                    error: err,
                                });
                        }
                    });
                }

                next();
            } catch (error) {
                ctx.logger
                    .tag('middleware', 'csrf')
                    .error('CSRF token generation failed', { error });
                res.locals.csrfToken = '';
                next();
            }
        },
    ];
}

export function createAppLocalStateMiddleware(ctx: AppContext) {
    const FORM_DATA_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

    return async (
        req: Request<ParamsDictionary, Response, SessionInputBody>,
        res: Response,
        next: NextFunction,
    ) => {
        try {
            // Skip for API routes - they don't need template locals
            if (req.path.startsWith('/api/')) {
                return next();
            }

            if (req.method === 'GET' && req.path === '/') {
                const query = ctx.utils.search.getSearchQuery(req);
                const session = req.session;
                res.locals.searchQuery = query;

                if (
                    query &&
                    !session?.input &&
                    !session?.errors &&
                    Object.keys(session?.flash ?? {}).length === 0
                ) {
                    return next();
                }
            }

            // Set session input for form data before setting up locals
            if (FORM_DATA_METHODS.has(req.method) && req.session) {
                req.session.input = req.body;
            }

            const state = createSetupAppLocals(ctx)(req, res);

            // Load branding settings from database (cached in repository)
            state.branding = await ctx.models.settings.getBranding();

            // Clear session input and errors after setting locals
            // This ensures they're available for the current request only
            if (req.session) {
                delete req.session.input;
                delete req.session.errors;
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}

const USER_CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export function createAuthenticationMiddleware(ctx: AppContext) {
    return async function authenticationMiddleware(
        req: Request,
        res: Response,
        next: NextFunction,
    ) {
        try {
            const apiKey = ctx.utils.request.extractApiKey(req);

            let user: User | null = null;
            let needsRefresh = false;

            if (req.session?.user) {
                const cachedAt = req.session.userCachedAt || 0;
                const cacheExpired = Date.now() - cachedAt > USER_CACHE_TTL;

                if (!cacheExpired && req.session.user.id) {
                    // Use cached user data - already has parsed column_preferences
                    user = req.session.user;
                } else {
                    // Cache expired or missing timestamp, refresh from DB
                    needsRefresh = true;
                    user = await ctx.models.users.read(req.session.user.id);

                    // If user exists in session but not in DB, clear the session
                    if (!user) {
                        req.session.destroy((err: Error | undefined) => {
                            if (err) {
                                ctx.logger
                                    .tag('middleware', 'auth')
                                    .error('Session destruction error', { error: err });
                            }
                        });
                    }
                }
            }

            if (apiKey) {
                const apiKeyPayload = await ctx.utils.auth.verifyApiKey(apiKey);

                if (!apiKeyPayload) {
                    throw new ctx.errors.UnauthorizedError('Invalid API key or Bearer token', req);
                }

                user = await ctx.models.users.read(apiKeyPayload.userId);
                needsRefresh = true;
            }

            if (!user) {
                if (ctx.utils.request.isApiRequest(req)) {
                    throw new ctx.errors.UnauthorizedError('Unauthorized - API key required', req);
                }

                if (req.session) {
                    req.session.redirectTo = req.originalUrl || req.url;
                    req.session.save();
                }

                res.redirect('/?modal=login');

                return;
            }

            // On cache hit the session-stored user already has parsed column_preferences,
            // so only re-parse when we refreshed from DB.
            let parsedUser: User;

            if (needsRefresh) {
                parsedUser = {
                    ...user,
                    column_preferences: ctx.utils.util.parseColumnPreferences(
                        user?.column_preferences,
                    ),
                };
            } else {
                parsedUser = user;
            }

            req.user = parsedUser;

            // Only update session if we refreshed from DB
            if (req.session && needsRefresh) {
                req.session.user = parsedUser;
                req.session.userCachedAt = Date.now();
                req.session.save();
            }

            next();
        } catch (error) {
            ctx.logger.tag('middleware', 'auth').error('Authentication error', { error });
            next(error);
        }
    };
}

export function createRateLimitMiddleware(ctx: AppContext) {
    return ctx.libs.rateLimit({
        windowMs: 15 * 60 * 1000, // 15 minutes
        max: 100, // Limit each IP to 100 requests per windowMs
        standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
        legacyHeaders: false, // Disable the `X-RateLimit-*` headers
        handler: (req: Request, res: Response) => {
            if (ctx.utils.request.isApiRequest(req)) {
                return res.json({ message: 'Too many requests, please try again later.' });
            }

            return res.status(429).render('general/rate-limit.html');
        },
        skip: (_req: Request, _res: Response) => ctx.config.app.env !== 'production',
    });
}

export function createLayoutMiddleware(options: LayoutOptions = {}) {
    const { defaultLayout } = {
        defaultLayout: '_layouts/public.html',
        ...options,
    };

    return (_req: Request, res: Response, next: NextFunction) => {
        res.locals.defaultLayout = defaultLayout;
        next();
    };
}

export function createCapMiddleware(ctx: AppContext) {
    return async function capMiddleware(
        req: Request<ParamsDictionary, Response, CapTokenBody>,
        _res: Response,
        next: NextFunction,
    ) {
        try {
            if (ctx.config.app.env !== 'production') {
                req.logger.tag('middleware', 'cap').info('Skipping in non-production environment');

                return next();
            }

            if (req.method === 'GET' || ctx.utils.request.isApiRequest(req)) {
                return next();
            }

            const token = req.body['cap-token'];

            if (!token) {
                throw new ctx.errors.ValidationError({
                    email: 'Captcha verification failed: Missing token',
                });
            }

            await ctx.utils.util.verifyCapToken(token);

            next();
        } catch (error) {
            next(error);
        }
    };
}

export function createStaticAssetsMiddleware(ctx: AppContext) {
    const serve = ctx.libs.express.static('./public', {
        maxAge: '365d', // 1 year
        etag: true,
        lastModified: true,
        immutable: true,
        setHeaders: (res, path, _stat) => {
            if (path.match(/\.(css|js|png|jpg|jpeg|gif|webp|svg|ico|woff|woff2|ttf|eot|txt)$/)) {
                res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
                res.setHeader('Vary', 'Accept-Encoding');
            }
        },
    });

    return (req: Request, res: Response, next: NextFunction) => {
        if (req.path === '/') {return next();}

        serve(req, res, next);
    };
}
