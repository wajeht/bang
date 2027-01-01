import { and, asc, desc, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';

/** Finds the text anywhere in a column. Wildcards in the text count as plain characters. */
function contains(column: AnyColumn, text: string) {
    const pattern = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
    return sql`${column} like ${pattern} escape '\\'`;
}

/** Every word has to appear in at least one of the columns. */
export function matches(
    q: string,
    columns: readonly AnyColumn[],
    otherwise?: (word: string) => SQL | undefined,
) {
    const words = q.split(/\s+/).filter(Boolean);
    return and(
        ...words.map((word) =>
            or(...columns.map((column) => contains(column, word)), otherwise?.(word)),
        ),
    );
}

/** Rows that are otherwise equal keep a steady order across pages. */
export function order(direction: 'asc' | 'desc', ...columns: (AnyColumn | SQL)[]) {
    return columns.map(direction === 'asc' ? asc : desc);
}

export function offset({ page, perPage }: { page: number; perPage: number }) {
    return (page - 1) * perPage;
}
