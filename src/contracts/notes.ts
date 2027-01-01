import { z } from 'zod';
import { hasChange, title } from './fields.ts';
import { listQuery } from './list.ts';

export const noteSorts = ['createdAt', 'title', 'content', 'pinned', 'hidden'] as const;
export const notesQuery = listQuery(noteSorts);

const fields = z.strictObject({
    title,
    /** Markdown. Pasted pictures make some notes large. */
    content: z.string().min(1).max(5_000_000),
    pinned: z.boolean(),
    hidden: z.boolean(),
});
export const noteInput = fields.partial({ pinned: true, hidden: true });
export type NoteInput = z.infer<typeof noteInput>;
export const noteChange = fields.partial().refine(hasChange, 'Nothing changed.');
export type NoteChange = z.infer<typeof noteChange>;
