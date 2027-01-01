import { Hono } from 'hono';
import { bangsQuery } from '../../../contracts/bangs.ts';
import { listBangs } from '../../catalog/list.ts';
import type { AppContext } from '../../context.ts';
import { rejectApiKeys, requireAdmin, requireUser } from '../middleware.ts';
import { queryInput } from '../validate.ts';

/** The shortcuts that come with the app, for everyone to look through. */
export function createBangsRoutes({ previews, auth, secureCookies }: AppContext) {
    return new Hono()
        .get('/', queryInput(bangsQuery), (c) =>
            c.json(listBangs({ perPage: 100, ...c.req.valid('query') })),
        )
        .post('/previews', requireUser(auth, secureCookies), rejectApiKeys, requireAdmin, (c) =>
            c.json(previews.prepareCatalog(), 202),
        );
}
