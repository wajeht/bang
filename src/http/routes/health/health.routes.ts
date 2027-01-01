import { Hono } from 'hono';
import type { AppContext } from '../../context.ts';

export function createHealthRoutes({ health }: Pick<AppContext, 'health'>) {
    return new Hono().get('/', (c) => {
        c.header('Cache-Control', 'no-store');
        if (!health.isReady()) return c.json({ status: 'unavailable' }, 503);
        return c.json({ status: 'ok' });
    });
}
