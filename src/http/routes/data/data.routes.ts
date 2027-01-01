import { Hono } from 'hono';
import { accountRemoval, dataFile, dataRemoval, exportQuery } from '../../../contracts/data.ts';
import type { AppContext } from '../../context.ts';
import { downloadHeaders } from '../../utils/download.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

/** Part of the account. */
export function createDataRoutes({ data }: AppContext) {
    return new Hono<UserEnv>()
        .get('/export', queryInput(exportQuery), (c) =>
            c.json(
                data.exportData(c.var.user, c.req.valid('query').sections),
                200,
                downloadHeaders('bang', 'json'),
            ),
        )
        .post('/import', jsonBody(dataFile), (c) =>
            c.json(data.importData(c.var.user, c.req.valid('json'))),
        )
        .delete('/data', jsonBody(dataRemoval), (c) => {
            data.removeData(c.var.user, c.req.valid('json').sections);
            return c.json({ ok: true });
        })
        .delete('/', jsonBody(accountRemoval), async (c) => {
            await data.removeAccount(c.var.user, c.req.valid('json'));
            return c.json({ ok: true });
        });
}
