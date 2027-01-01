import { z } from 'zod';
import { hasChange, title } from './fields.ts';
import { listQuery } from './list.ts';
import { clockTime, frequencies } from './preferences.ts';

export const reminderSorts = ['dueAt', 'title', 'content', 'frequency', 'createdAt'] as const;
export const remindersQuery = listQuery(reminderSorts, 'asc');

/** Either again and again or on one day. Without a time, the person's usual one counts. */
export const schedule = z.union([
    z.strictObject({ frequency: z.enum(frequencies), time: clockTime.optional() }),
    z.strictObject({ date: z.iso.date(), time: clockTime.optional() }),
]);
export type Schedule = z.infer<typeof schedule>;

const fields = z.strictObject({
    title,
    content: z.string().trim().max(10_000),
    schedule,
});
export const reminderInput = fields.partial({ content: true });
export type ReminderInput = z.infer<typeof reminderInput>;
export const reminderChange = fields.partial().refine(hasChange, 'Nothing changed.');
export type ReminderChange = z.infer<typeof reminderChange>;
