import { join } from 'path';
import { Hono } from 'hono';
import { createApp } from '../http/app.ts';
import { createTestContext } from './helpers/app.ts';

const { context, mails } = createTestContext({ limitRequests: false });
const app = new Hono()
    // Browser tests can't open an inbox.
    .get('/test/login-token', (c) => {
        const mail = mails.findLast(({ to }) => to === c.req.query('email'));
        return c.text(/\/login#(\S+)/.exec(mail?.text ?? '')?.[1] ?? '');
    })
    .route('/', createApp(context, join(import.meta.dirname, '../../dist/client')));
Bun.serve({ hostname: '127.0.0.1', port: 4173, fetch: app.fetch });
