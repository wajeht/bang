import { Hono } from 'hono';
import { actionChange, actionInput, actionsQuery } from '../../../contracts/actions.ts';
import { idList } from '../../../contracts/list.ts';
import type { AppContext } from '../../context.ts';
import { idParam } from '../../utils/id.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

export function createActionsRoutes({ actions }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(actionsQuery), (c) => {
            const { perPage } = c.var.user.preferences.actions;
            return c.json(actions.list(c.var, { perPage, ...c.req.valid('query') }));
        })
        .post('/', jsonBody(actionInput), (c) =>
            c.json(actions.create(c.var, c.req.valid('json')), 201),
        )
        .delete('/', jsonBody(idList), (c) =>
            c.json(actions.remove(c.var, c.req.valid('json').ids)),
        )
        .get('/:id', idParam(), (c) => c.json(actions.get(c.var, c.req.valid('param').id)))
        .patch('/:id', idParam(), jsonBody(actionChange), (c) =>
            c.json(actions.update(c.var, c.req.valid('param').id, c.req.valid('json'))),
        );
}
