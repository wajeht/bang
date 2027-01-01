import { Hono } from 'hono';
import { idList } from '../../../contracts/list.ts';
import { reminderChange, reminderInput, remindersQuery } from '../../../contracts/reminders.ts';
import type { AppContext } from '../../context.ts';
import { idParam } from '../../utils/id.ts';
import type { UserEnv } from '../middleware.ts';
import { jsonBody, queryInput } from '../validate.ts';

export function createRemindersRoutes({ reminders }: AppContext) {
    return new Hono<UserEnv>()
        .get('/', queryInput(remindersQuery), (c) => {
            const { id, preferences } = c.var.user;
            const { perPage } = preferences.reminders;
            return c.json(reminders.list(id, { perPage, ...c.req.valid('query') }));
        })
        .post('/', jsonBody(reminderInput), (c) =>
            c.json(reminders.create(c.var.user, c.req.valid('json')), 201),
        )
        .delete('/', jsonBody(idList), (c) =>
            c.json(reminders.remove(c.var.user.id, c.req.valid('json').ids)),
        )
        .post('/reschedule', (c) => c.json(reminders.reschedule(c.var.user)))
        .get('/:id', idParam(), (c) =>
            c.json(reminders.get(c.var.user.id, c.req.valid('param').id)),
        )
        .patch('/:id', idParam(), jsonBody(reminderChange), (c) =>
            c.json(reminders.update(c.var.user, c.req.valid('param').id, c.req.valid('json'))),
        );
}
