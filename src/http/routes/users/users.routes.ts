import { Hono } from 'hono';
import { idList } from '../../../contracts/list.ts';
import { usersQuery } from '../../../contracts/users.ts';
import type { AppContext } from '../../context.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

/** Only for admins. */
export function createUsersRoutes({ users }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(usersQuery), (c) => {
            const { perPage } = c.var.user.preferences.users;
            return c.json(users.list({ perPage, ...c.req.valid('query') }));
        })
        .delete('/', jsonBody(idList), (c) => c.json(users.remove(c.req.valid('json').ids)));
}
