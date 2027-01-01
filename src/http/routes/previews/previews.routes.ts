import { Hono } from 'hono';
import { previewRequest } from '../../../contracts/previews.ts';
import type { AppContext } from '../../context.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody } from '../validate.ts';

export function createPreviewsRoutes({ previews }: AppContext) {
    return new Hono<UserEnv>().post('/', jsonBody(previewRequest), (c) =>
        c.json(previews.prepare(c.var.user.id, c.req.valid('json').section), 202),
    );
}
