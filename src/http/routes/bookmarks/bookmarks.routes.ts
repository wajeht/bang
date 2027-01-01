import { Hono } from 'hono';
import { bookmarkChange, bookmarkInput, bookmarksQuery } from '../../../contracts/bookmarks.ts';
import { idList } from '../../../contracts/list.ts';
import type { AppContext } from '../../context.ts';
import { downloadHeaders } from '../../utils/download.ts';
import { idParam } from '../../utils/id.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

export function createBookmarksRoutes({ bookmarks }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(bookmarksQuery), (c) => {
            const { perPage } = c.var.user.preferences.bookmarks;
            return c.json(bookmarks.list(c.var, { perPage, ...c.req.valid('query') }));
        })
        .post('/', jsonBody(bookmarkInput), async (c) =>
            c.json(await bookmarks.create(c.var, c.req.valid('json')).titled, 201),
        )
        .delete('/', jsonBody(idList), (c) =>
            c.json(bookmarks.remove(c.var, c.req.valid('json').ids)),
        )
        .get('/export', (c) =>
            c.html(bookmarks.exportHtml(c.var.user.id), 200, downloadHeaders('bookmarks', 'html')),
        )
        .get('/:id', idParam(), (c) => c.json(bookmarks.get(c.var, c.req.valid('param').id)))
        .patch('/:id', idParam(), jsonBody(bookmarkChange), (c) =>
            c.json(bookmarks.update(c.var, c.req.valid('param').id, c.req.valid('json'))),
        );
}
