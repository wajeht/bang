import type { Knex } from 'knex';
import { rebuildSearchIndex } from '../rebuild-search-index.js';

export async function up(knex: Knex) {
    await rebuildSearchIndex(knex, 'bookmarks', true);
}

export async function down(knex: Knex) {
    await rebuildSearchIndex(knex, 'bookmarks', false);
}
