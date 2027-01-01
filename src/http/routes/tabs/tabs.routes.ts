import { Hono } from 'hono';
import { idList } from '../../../contracts/list.ts';
import {
    tabChange,
    tabInput,
    tabItemChange,
    tabItemInput,
    tabsQuery,
} from '../../../contracts/tabs.ts';
import type { AppContext } from '../../context.ts';
import { idParam, itemParam } from '../../utils/id.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

export function createTabsRoutes({ tabs }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(tabsQuery), (c) => {
            const { id, preferences } = c.var.user;
            const { perPage } = preferences.tabs;
            return c.json(tabs.list(id, { perPage, ...c.req.valid('query') }));
        })
        .post('/', jsonBody(tabInput), (c) =>
            c.json(tabs.create(c.var.user.id, c.req.valid('json')), 201),
        )
        .delete('/', jsonBody(idList), (c) =>
            c.json(tabs.remove(c.var.user.id, c.req.valid('json').ids)),
        )
        .get('/:id', idParam(), (c) => c.json(tabs.get(c.var.user.id, c.req.valid('param').id)))
        .patch('/:id', idParam(), jsonBody(tabChange), (c) =>
            c.json(tabs.update(c.var.user.id, c.req.valid('param').id, c.req.valid('json'))),
        )
        .post('/:id/items', idParam(), jsonBody(tabItemInput), (c) =>
            c.json(tabs.addItem(c.var.user.id, c.req.valid('param').id, c.req.valid('json')), 201),
        )
        .patch('/:id/items/:itemId', itemParam(), jsonBody(tabItemChange), (c) => {
            const { id, itemId } = c.req.valid('param');
            return c.json(tabs.updateItem(c.var.user.id, id, itemId, c.req.valid('json')));
        })
        .delete('/:id/items/:itemId', itemParam(), (c) => {
            const { id, itemId } = c.req.valid('param');
            return c.json(tabs.removeItem(c.var.user.id, id, itemId));
        });
}
