import { Hono } from 'hono';
import { searchQuery } from '../../../contracts/search.ts';
import type { AppContext } from '../../context.ts';
import type { UserEnv } from '../middleware.ts';
import { queryInput } from '../validate.ts';

export function createSearchRoutes({ search }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(searchQuery), (c) =>
            c.json(search.find(c.var, c.req.valid('query').q)),
        )
        .get('/suggestions', queryInput(searchQuery), (c) =>
            c.json(search.suggest(c.var.user.id, c.req.valid('query').q)),
        );
}
