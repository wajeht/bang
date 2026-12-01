import type { Knex } from 'knex';
import { rebuildSearchIndex } from '../rebuild-search-index.js';

export async function up(knex: Knex) {
    await rebuildSearchIndex(knex, 'notes', { scoped: true });
}

export async function down(knex: Knex) {
    await rebuildSearchIndex(knex, 'notes', { scoped: false });
}
