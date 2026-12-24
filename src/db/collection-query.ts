import type { Knex } from 'knex';
import type { AppContext } from '../type.js';
import { escapeLikePattern } from '../utils/sql-like.js';

const WHITESPACE = /\s+/;

export function filterCollection(
    ctx: AppContext,
    query: Knex.QueryBuilder,
    search: string,
    table: string,
    fields: ReadonlyArray<string>,
) {
    const index = `${table}_fts`;
    const ftsQuery = ctx.utils.util.buildFtsQuery(search);

    if (ftsQuery) {
        query.whereIn(
            `${table}.id`,
            ctx.db.select('rowid').from(index).whereRaw('?? MATCH ?', [index, ftsQuery]),
        );

        return;
    }

    for (const term of search.toLowerCase().trim().split(WHITESPACE)) {
        if (!term) {
            continue;
        }

        const pattern = `%${escapeLikePattern(term)}%`;
        query.andWhere((builder) => {
            for (const field of fields) {
                builder.orWhereRaw(String.raw`LOWER(??) LIKE ? ESCAPE '\'`, [field, pattern]);
            }
        });
    }
}

export function pickUpdateFields<T extends object>(
    updates: T,
    allowed: ReadonlySet<string>,
): Partial<T> {
    const fields: Partial<T> = {};

    for (const key in updates) {
        if (Object.hasOwn(updates, key) && allowed.has(key)) {
            fields[key] = updates[key];
        }
    }

    if (Object.keys(fields).length === 0) {
        throw new Error('No valid fields provided for update');
    }

    return fields;
}
