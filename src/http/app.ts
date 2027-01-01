import { extname, join } from 'path';
import { serveStatic } from '@hono/bun';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { NONCE, secureHeaders, type SecureHeadersVariables } from 'hono/secure-headers';
import type { AppContext } from './context.ts';
import { createSearchBox } from './routes/command/index.ts';
import { createHealthRoutes } from './routes/health/index.ts';
import { createApi } from './routes/index.ts';

const contentSecurityPolicy = {
    defaultSrc: ["'self'"],
    // The captcha runs WebAssembly and evaluates its checks in a frame with the nonce.
    scriptSrc: ["'self'", NONCE, "'unsafe-eval'", 'blob:', 'https://umami.jaw.dev'],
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
    const app = new Hono<{ Variables: SecureHeadersVariables }>();
    app.use(secureHeaders({ contentSecurityPolicy }));
    app.use(compress());
    app.route('/healthz', createHealthRoutes(context));
    app.route('/api', createApi(context));
    app.all('/api/*', (c) => c.json({ error: 'Not found' }, 404));

    app.route('/', createSearchBox(context));

    if (clientDirectory) {
        const index = Bun.file(join(clientDirectory, 'index.html'));
        // Vite puts a hash in these names, so they never change.
        app.use('/assets/*', async (c, next) => {
            await next();
            if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
        });
        app.get('*', async (c, next) => {
            c.header('Cache-Control', 'no-cache');
            await next();
        });
        app.get('*', async (c, next) => {
            const isPage = !extname(c.req.path) && c.req.header('Accept')?.includes('text/html');
            if (c.req.path !== '/' && !isPage) return next();
            const nonce = c.get('secureHeadersNonce') ?? '';
            return c.html((await index.text()).replaceAll('PAGE_NONCE', nonce));
        });
        app.get('*', serveStatic({ root: clientDirectory }));
    }
    return app;
}
