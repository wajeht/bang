import type { Knex } from 'knex';
import { rebuildSearchIndex } from '../rebuild-search-index.js';

export async function up(knex: Knex) {
    await rebuildSearchIndex(knex, 'notes', true);
}

export async function down(knex: Knex) {
    await rebuildSearchIndex(knex, 'notes', false);
}
