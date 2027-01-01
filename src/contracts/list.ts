import { z } from 'zod';

/** The first column is the one a list starts sorted by. */
export function listQuery<const T extends readonly [string, ...string[]]>(
    sorts: T,
    direction: 'asc' | 'desc' = 'desc',
) {
    return z.object({
        /** Every word has to appear somewhere. */
        q: z.string().trim().max(200).default(''),
        page: z.coerce.number().int().min(1).default(1),
        /** Without one, the person's own preference counts. */
        perPage: z.coerce.number().int().min(1).max(500).optional(),
        sort: z.enum(sorts).default(sorts[0]),
        direction: z.enum(['asc', 'desc']).default(direction),
        /** Hidden items are only included when asked for. */
        hidden: z.stringbool().default(false),
    });
}

export interface ListQuery<Sort extends string> {
    readonly q: string;
    readonly page: number;
    readonly perPage: number;
    readonly sort: Sort;
    readonly direction: 'asc' | 'desc';
    readonly hidden: boolean;
}

export interface Page<T> {
    readonly rows: T[];
    readonly total: number;
    readonly pages: number;
}

export function createPage<T>(rows: T[], total: number, perPage: number): Page<T> {
    return { rows, total, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export const idList = z.strictObject({ ids: z.array(z.int().positive()).min(1).max(1000) });
