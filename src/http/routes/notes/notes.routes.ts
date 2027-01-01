import { Hono } from 'hono';
import { idList } from '../../../contracts/list.ts';
import { noteChange, noteInput, notesQuery } from '../../../contracts/notes.ts';
import type { AppContext } from '../../context.ts';
import { idParam } from '../../utils/id.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

export function createNotesRoutes({ notes }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(notesQuery), (c) => {
            const { perPage } = c.var.user.preferences.notes;
            return c.json(notes.list(c.var, { perPage, ...c.req.valid('query') }));
        })
        .post('/', jsonBody(noteInput), (c) =>
            c.json(notes.create(c.var, c.req.valid('json')), 201),
        )
        .delete('/', jsonBody(idList), (c) => c.json(notes.remove(c.var, c.req.valid('json').ids)))
        .get('/:id', idParam(), (c) => c.json(notes.get(c.var, c.req.valid('param').id)))
        .patch('/:id', idParam(), jsonBody(noteChange), (c) =>
            c.json(notes.update(c.var, c.req.valid('param').id, c.req.valid('json'))),
        );
}
