import { Hono } from 'hono';
import { siteChange } from '../../../contracts/site.ts';
import type { AppContext } from '../../context.ts';
import { rejectApiKeys, requireAdmin, requireUser } from '../middleware.ts';
import { jsonBody } from '../validate.ts';

/** Everyone sees how the site looks, and admins change it. */
export function createSiteRoutes({ site, auth, secureCookies }: AppContext) {
    return new Hono()
        .get('/', (c) => c.json(site.get()))
        .patch(
            '/',
            requireUser(auth, secureCookies),
            rejectApiKeys,
            requireAdmin,
            jsonBody(siteChange),
            (c) => c.json(site.update(c.req.valid('json'))),
        );
}
