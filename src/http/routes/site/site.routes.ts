import { Hono } from 'hono';
import type { AppContext } from '../../context.ts';

export function createSiteRoutes({ site }: Pick<AppContext, 'site'>) {
    return new Hono().get('/', (c) => c.json(site.get()));
}
