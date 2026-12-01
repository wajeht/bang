import type { Knex } from 'knex';
import { rebuildSearchIndex } from '../rebuild-search-index.js';

export async function up(knex: Knex) {
    await rebuildSearchIndex(knex, 'bangs', { scoped: true });
    await rebuildSearchIndex(knex, 'reminders', { scoped: true });
}

export async function down(knex: Knex) {
    await rebuildSearchIndex(knex, 'reminders', { scoped: false });
    await rebuildSearchIndex(knex, 'bangs', { scoped: false });
}
