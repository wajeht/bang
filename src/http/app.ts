import { extname } from 'path';
import { serveStatic } from '@hono/bun';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { secureHeaders } from 'hono/secure-headers';
import type { AppContext } from './context.ts';
import { createSearchBox } from './routes/command/index.ts';
import { createHealthRoutes } from './routes/health/index.ts';
import { createApi } from './routes/index.ts';

const contentSecurityPolicy = {
    defaultSrc: ["'self'"],
    // The captcha runs WebAssembly and evaluates its checks.
    scriptSrc: ["'self'", "'unsafe-eval'", 'blob:', 'https://umami.jaw.dev'],
    workerSrc: ["'self'", 'blob:'],
    connectSrc: [
        "'self'",
        'https://umami.jaw.dev',
        'https://cap.jaw.dev',
        'https://cdn.jsdelivr.net',
    ],
    styleSrc: ["'self'", "'unsafe-inline'"],
    // Notes can show pictures from anywhere.
    imgSrc: ["'self'", 'data:', 'https:'],
    frameAncestors: ["'none'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
};

export function createApp(context: AppContext, clientDirectory?: string) {
    const app = new Hono();
    app.use(secureHeaders({ contentSecurityPolicy }));
    app.use(compress());
    app.route('/healthz', createHealthRoutes(context));
    app.route('/api', createApi(context));
    app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));

    app.route('/', createSearchBox(context));

    if (clientDirectory) {
        const index = serveStatic({ root: clientDirectory, path: 'index.html' });
        // Vite puts a hash in these names, so they never change.
        app.use('/assets/*', async (c, next) => {
            await next();
            if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
        });
        app.get('*', async (c, next) => {
            c.header('Cache-Control', 'no-cache');
            await next();
        });
        app.get('*', serveStatic({ root: clientDirectory }));
        app.get('*', (c, next) => {
            if (extname(c.req.path) || !c.req.header('Accept')?.includes('text/html')) {
                return next();
            }
            return index(c, next);
        });
    }
    return app;
}
