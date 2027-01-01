import { Hono } from 'hono';
import {
    accountChange,
    hiddenPasswordChange,
    hiddenPasswordRemoval,
    preferencesChange,
} from '../../../contracts/account.ts';
import type { AppContext } from '../../context.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody } from '../validate.ts';

export function createAccountRoutes({ account }: AppContext) {
    return new Hono<UserEnv>()
        .patch('/', jsonBody(accountChange), (c) =>
            c.json(account.update(c.var.user, c.req.valid('json'))),
        )
        .patch('/preferences', jsonBody(preferencesChange), (c) =>
            c.json(account.updatePreferences(c.var.user, c.req.valid('json'))),
        )
        .put('/hidden-password', jsonBody(hiddenPasswordChange), async (c) =>
            c.json(await account.setHiddenPassword(c.var.user, c.req.valid('json'))),
        )
        .delete('/hidden-password', jsonBody(hiddenPasswordRemoval), async (c) =>
            c.json(await account.removeHiddenPassword(c.var.user, c.req.valid('json').current)),
        );
}
