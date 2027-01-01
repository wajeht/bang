import { z } from 'zod';
import { hasChange, title, trigger, webUrl } from './fields.ts';
import { listQuery } from './list.ts';

export const actionTypes = ['search', 'redirect'] as const;

export const actionSorts = [
    'createdAt',
    'name',
    'trigger',
    'url',
    'type',
    'usageCount',
    'lastUsedAt',
    'hidden',
] as const;
export const actionsQuery = listQuery(actionSorts);

const fields = z.strictObject({
    name: title,
    trigger,
    /** Searches put the words where it says {query}. */
    url: webUrl,
    type: z.enum(actionTypes),
    hidden: z.boolean(),
});
export const actionInput = fields.partial({ hidden: true });
export type ActionInput = z.infer<typeof actionInput>;
export const actionChange = fields.partial().refine(hasChange, 'Nothing changed.');
export type ActionChange = z.infer<typeof actionChange>;
