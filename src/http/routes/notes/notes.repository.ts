import { and, count, eq, getTableColumns, inArray, sql } from 'drizzle-orm';
import { createPage, type ListQuery } from '../../../contracts/list.ts';
import { markdownPreview } from '../../../contracts/markdown.ts';
import type { NoteChange, noteSorts } from '../../../contracts/notes.ts';
import type { Database } from '../../db/index.ts';
import { matches, offset, order } from '../../db/list.ts';
import { notes } from '../../db/schema.ts';

export type Note = typeof notes.$inferSelect;

const { content: _, ...columns } = getTableColumns(notes);
/** Lists only show how a note begins, as some notes are huge. */
const start = sql<string>`substr(${notes.content}, 1, 2000)`;

export function createNotesRepository(db: Database) {
    const owned = (userId: number, id: number) => and(eq(notes.id, id), eq(notes.userId, userId));

    return {
        /** Pinned ones always come first. */
        list(userId: number, query: ListQuery<(typeof noteSorts)[number]>) {
            const where = and(
                eq(notes.userId, userId),
                query.hidden ? undefined : eq(notes.hidden, false),
                matches(query.q, [notes.title, notes.content]),
            );
            const rows = db
                .select({ ...columns, start })
                .from(notes)
                .where(where)
                .orderBy(
                    ...order('desc', notes.pinned),
                    ...order(query.direction, notes[query.sort], notes.id),
                )
                .limit(query.perPage)
                .offset(offset(query))
                .all()
                .map(({ start: text, ...note }) => ({ ...note, preview: markdownPreview(text) }));
            const total = db.select({ total: count() }).from(notes).where(where).get()?.total;
            return createPage(rows, total ?? 0, query.perPage);
        },
        get: (userId: number, id: number) => db.select().from(notes).where(owned(userId, id)).get(),
        create: (value: typeof notes.$inferInsert) =>
            db.insert(notes).values(value).returning().get(),
        update: (userId: number, id: number, value: NoteChange) =>
            db.update(notes).set(value).where(owned(userId, id)).returning().get(),
        remove: (userId: number, ids: number[]) =>
            db
                .delete(notes)
                .where(and(eq(notes.userId, userId), inArray(notes.id, ids)))
                .returning({ id: notes.id })
                .all().length,
    };
}

export type NotesRepository = ReturnType<typeof createNotesRepository>;
