import { sql, type AnyColumn } from 'drizzle-orm';

/** Finds the text anywhere in a column. Wildcards in the text count as plain characters. */
export function contains(column: AnyColumn, text: string) {
    const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
    return sql`${column} like ${pattern} escape '\\'`;
}
