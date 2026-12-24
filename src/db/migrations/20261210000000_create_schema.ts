import type { Knex } from 'knex';

const FTS_OPTIONS = "tokenize='unicode61 remove_diacritics 2', prefix='2 3'";

const BANGS_FTS = {
    table: 'bangs',
    ftsTable: 'bangs_fts',
    updateWhen:
        'WHEN old.id IS NOT new.id OR old.name IS NOT new.name OR old.trigger IS NOT new.trigger OR old.url IS NOT new.url',
    columns: ['name', 'trigger_text', 'url'],
    values: ["COALESCE(name, '')", "COALESCE(trigger, '')", "COALESCE(url, '')"],
    newValues: ["COALESCE(new.name, '')", "COALESCE(new.trigger, '')", "COALESCE(new.url, '')"],
};

const SIMPLE_TABLES = [
    {
        table: 'bookmarks',
        ftsTable: 'bookmarks_fts',
        columns: ['title', 'url'],
        values: ["COALESCE(title, '')", "COALESCE(url, '')"],
        newValues: ["COALESCE(new.title, '')", "COALESCE(new.url, '')"],
    },
    BANGS_FTS,
    {
        table: 'notes',
        ftsTable: 'notes_fts',
        columns: ['title', 'body'],
        values: ["COALESCE(title, '')", "COALESCE(content, '')"],
        newValues: ["COALESCE(new.title, '')", "COALESCE(new.content, '')"],
    },
    {
        table: 'reminders',
        ftsTable: 'reminders_fts',
        columns: ['title', 'body', 'frequency'],
        values: ["COALESCE(title, '')", "COALESCE(content, '')", "COALESCE(frequency, '')"],
        newValues: [
            "COALESCE(new.title, '')",
            "COALESCE(new.content, '')",
            "COALESCE(new.frequency, '')",
        ],
    },
];

const TRIGGERS = [
    'bookmarks_fts_ai',
    'bookmarks_fts_ad',
    'bookmarks_fts_au',
    'bangs_fts_ai',
    'bangs_fts_ad',
    'bangs_fts_au',
    'notes_fts_ai',
    'notes_fts_ad',
    'notes_fts_au',
    'reminders_fts_ai',
    'reminders_fts_ad',
    'reminders_fts_au',
    'tabs_fts_ai',
    'tabs_fts_ad',
    'tabs_fts_au',
    'tab_items_fts_ai',
    'tab_items_fts_ad',
    'tab_items_fts_au',
];

const FTS_TABLES = [
    'tab_items_fts',
    'tabs_fts',
    'reminders_fts',
    'notes_fts',
    'bangs_fts',
    'bookmarks_fts',
];

async function createUpdateTrigger(
    knex: Knex,
    table: (typeof SIMPLE_TABLES)[number],
    condition: string,
) {
    await knex.raw(`
            CREATE TRIGGER IF NOT EXISTS ${table.ftsTable}_au
            AFTER UPDATE ON ${table.table}
            ${condition}
            BEGIN
                DELETE FROM ${table.ftsTable} WHERE rowid = old.id;
                INSERT INTO ${table.ftsTable}(rowid, ${table.columns.join(', ')})
                VALUES (new.id, ${table.newValues.join(', ')});
            END
        `);
}

function tabsFtsSelect(idExpression: string): string {
    return `
        SELECT
            tabs.id,
            COALESCE(tabs.title, ''),
            COALESCE(tabs.trigger, ''),
            COALESCE((
                SELECT group_concat(
                    COALESCE(tab_items.title, '') || ' ' || COALESCE(tab_items.url, ''),
                    ' '
                )
                FROM tab_items
                WHERE tab_items.tab_id = tabs.id
            ), '')
        FROM tabs
        WHERE tabs.id IN (${idExpression})
    `;
}

export async function up(knex: Knex): Promise<void> {
    if (!(await knex.schema.hasTable('sessions'))) {
        await knex.schema.createTable('sessions', (table) => {
            table.string('sid', 255).primary().notNullable();
            table.json('sess').notNullable();
            table.timestamp('expired').notNullable();

            table.index(['expired'], 'sessions_expired_index');
        });
    }

    if (!(await knex.schema.hasTable('users'))) {
        await knex.schema.createTable('users', (table) => {
            table.increments('id').primary();
            table.string('username').unique().notNullable();
            table.string('email').unique().notNullable();
            table.boolean('is_admin').defaultTo(false);
            table.boolean('autocomplete_search_on_homepage').defaultTo(false);
            table.string('default_search_provider').defaultTo('duckduckgo');
            table.string('api_key').unique().nullable();
            table.integer('api_key_version').defaultTo(0).notNullable();
            table.timestamp('api_key_created_at').nullable();
            table.json('column_preferences').defaultTo(
                JSON.stringify({
                    bookmarks: {
                        title: true,
                        url: true,
                        default_per_page: 10,
                        created_at: true,
                        pinned: true,
                        hidden: true,
                    },
                    actions: {
                        name: true,
                        trigger: true,
                        url: true,
                        default_per_page: 10,
                        last_read_at: true,
                        usage_count: true,
                        created_at: true,
                        hidden: true,
                    },
                    notes: {
                        title: true,
                        content: true,
                        default_per_page: 10,
                        created_at: true,
                        pinned: true,
                        view_type: 'table',
                        hidden: true,
                    },
                    tabs: {
                        title: true,
                        trigger: true,
                        items_count: true,
                        default_per_page: 10,
                        created_at: true,
                    },
                    reminders: {
                        title: true,
                        content: true,
                        due_date: true,
                        frequency: true,
                        default_per_page: 10,
                        created_at: true,
                        default_reminder_timing: 'daily',
                        default_reminder_time: '09:00',
                    },
                    users: {
                        username: true,
                        email: true,
                        is_admin: true,
                        default_per_page: 10,
                        email_verified_at: true,
                        created_at: true,
                    },
                }),
            );
            table.timestamp('email_verified_at').nullable();
            table.string('timezone').defaultTo('UTC');
            table.string('hidden_items_password').nullable();
            table.timestamps(true, true);

            table.index('api_key');
            table.index(['email', 'is_admin', 'username']);
        });
    }

    if (!(await knex.schema.hasTable('bookmarks'))) {
        await knex.schema.createTable('bookmarks', (table) => {
            table.increments('id').primary();
            table
                .integer('user_id')
                .unsigned()
                .references('id')
                .inTable('users')
                .onDelete('CASCADE');
            table.text('url').notNullable();
            table.string('title');
            table.boolean('pinned').defaultTo(false);
            table.boolean('hidden').defaultTo(false);
            table.timestamps(true, true);

            table.index(['user_id', 'created_at']);
            table.index(['user_id', 'pinned', 'created_at']);
            table.index(['user_id', 'hidden'], 'bookmarks_user_hidden_idx');
        });
    }

    if (!(await knex.schema.hasTable('bangs'))) {
        await knex.schema.createTable('bangs', (table) => {
            table.increments('id').primary();
            table
                .integer('user_id')
                .unsigned()
                .references('id')
                .inTable('users')
                .onDelete('CASCADE');
            table.string('trigger').notNullable();
            table.string('name').notNullable();
            table.string('action_type').notNullable().defaultTo('redirect');
            table.text('url').notNullable();
            table.boolean('hidden').defaultTo(false);
            table.timestamps(true, true);
            table.timestamp('last_read_at').nullable();
            table.integer('usage_count').defaultTo(0).notNullable();

            table.index(['user_id', 'last_read_at']);
            table.unique(['user_id', 'trigger']);
            table.index(['user_id', 'trigger']);
            table.index(['trigger'], 'bangs_trigger_idx');
            table.index(['user_id', 'created_at'], 'bangs_user_created_idx');
            table.index(['action_type'], 'bangs_action_type_idx');
            table.index(['user_id', 'usage_count'], 'bangs_user_usage_idx');
            table.index(['user_id', 'trigger', 'last_read_at'], 'bangs_user_trigger_last_read_idx');
            table.index(['user_id', 'hidden'], 'bangs_user_hidden_idx');
        });
    }

    if (!(await knex.schema.hasTable('notes'))) {
        await knex.schema.createTable('notes', (table) => {
            table.increments('id').primary();
            table
                .integer('user_id')
                .unsigned()
                .references('id')
                .inTable('users')
                .onDelete('CASCADE');
            table.string('title').notNullable();
            table.text('content').notNullable();
            table.boolean('pinned').defaultTo(false);
            table.boolean('hidden').defaultTo(false);
            table.timestamps(true, true);

            table.index(['user_id', 'created_at']);
            table.index(['user_id', 'pinned', 'created_at']);
            table.index(['user_id', 'hidden'], 'notes_user_hidden_idx');
        });
    }

    if (!(await knex.schema.hasTable('tabs'))) {
        await knex.schema.createTable('tabs', (table) => {
            table.increments('id').primary();
            table
                .integer('user_id')
                .unsigned()
                .references('id')
                .inTable('users')
                .onDelete('CASCADE');
            table.string('trigger').notNullable(); // e.g., 'worktabs'
            table.string('title').notNullable(); // e.g., 'Work Tabs'
            table.unique(['user_id', 'trigger']);
            table.timestamps(true, true);

            table.index(['user_id', 'created_at'], 'tabs_user_created_idx');
        });
    }

    if (!(await knex.schema.hasTable('tab_items'))) {
        await knex.schema.createTable('tab_items', (table) => {
            table.increments('id').primary();
            table.integer('tab_id').unsigned().references('id').inTable('tabs').onDelete('CASCADE');
            table.string('title').notNullable();
            table.text('url').notNullable();
            table.timestamps(true, true);

            table.index(['tab_id'], 'tab_items_tab_id_idx');
            table.index(['tab_id', 'created_at'], 'tab_items_tab_id_created_idx');
        });
    }

    if (!(await knex.schema.hasTable('reminders'))) {
        await knex.schema.createTable('reminders', (table) => {
            table.increments('id').primary();
            table
                .integer('user_id')
                .unsigned()
                .references('id')
                .inTable('users')
                .onDelete('CASCADE')
                .notNullable();
            table.string('title').notNullable(); // description/task
            table.text('content').nullable();
            table.string('reminder_type').defaultTo('once'); // once or recurring
            table.string('frequency').nullable(); // daily, weekly, or monthly
            table.timestamp('due_date').nullable();
            table.timestamps(true, true);

            table.index(['user_id', 'due_date']); // finding due reminders
            table.index(['user_id', 'reminder_type'], 'reminders_user_type_idx');
        });
    }

    if (!(await knex.schema.hasTable('settings'))) {
        await knex.schema.createTable('settings', (table) => {
            table.string('key').primary().notNullable();
            table.text('value').notNullable();
            table.timestamps(true, true);
        });

        await knex('settings').insert([
            { key: 'branding.app_name', value: 'Bang' },
            { key: 'branding.app_url', value: '' },
            { key: 'branding.show_footer', value: 'true' },
            { key: 'branding.show_search_page', value: 'true' },
            { key: 'branding.show_about_page', value: 'true' },
        ]);
    }

    if (!(await knex.schema.hasColumn('users', 'theme'))) {
        await knex.schema.alterTable('users', (table) => {
            table.string('theme').defaultTo('system');
        });
    }

    await knex.raw(`
        CREATE INDEX IF NOT EXISTS notes_visible_user_pinned_created_idx
        ON notes (user_id, pinned DESC, created_at DESC)
        WHERE hidden = 0 OR hidden IS NULL
    `);

    await knex.raw('DROP TRIGGER IF EXISTS bangs_fts_au');

    for (const table of SIMPLE_TABLES) {
        if (!(await knex.schema.hasTable(table.ftsTable))) {
            await knex.raw(
                `CREATE VIRTUAL TABLE ${table.ftsTable} USING fts5(${table.columns.join(', ')}, ${FTS_OPTIONS})`,
            );
            await knex.raw(
                `INSERT INTO ${table.ftsTable}(rowid, ${table.columns.join(', ')})
                 SELECT id, ${table.values.join(', ')}
                 FROM ${table.table}`,
            );
        }

        await knex.raw(`
            CREATE TRIGGER IF NOT EXISTS ${table.ftsTable}_ai
            AFTER INSERT ON ${table.table}
            BEGIN
                INSERT INTO ${table.ftsTable}(rowid, ${table.columns.join(', ')})
                VALUES (new.id, ${table.newValues.join(', ')});
            END
        `);

        await knex.raw(`
            CREATE TRIGGER IF NOT EXISTS ${table.ftsTable}_ad
            AFTER DELETE ON ${table.table}
            BEGIN
                DELETE FROM ${table.ftsTable} WHERE rowid = old.id;
            END
        `);

        await createUpdateTrigger(knex, table, table === BANGS_FTS ? BANGS_FTS.updateWhen : '');
    }

    if (!(await knex.schema.hasTable('tab_items_fts'))) {
        await knex.raw(`CREATE VIRTUAL TABLE tab_items_fts USING fts5(title, url, ${FTS_OPTIONS})`);
        await knex.raw(`
            INSERT INTO tab_items_fts(rowid, title, url)
            SELECT id, COALESCE(title, ''), COALESCE(url, '')
            FROM tab_items
        `);
    }

    if (!(await knex.schema.hasTable('tabs_fts'))) {
        await knex.raw(
            `CREATE VIRTUAL TABLE tabs_fts USING fts5(title, trigger_text, items, ${FTS_OPTIONS})`,
        );
        await knex.raw(`
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('tabs.id')}
        `);
    }

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tabs_fts_ai
        AFTER INSERT ON tabs
        BEGIN
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('new.id')};
        END
    `);

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tabs_fts_ad
        AFTER DELETE ON tabs
        BEGIN
            DELETE FROM tabs_fts WHERE rowid = old.id;
        END
    `);

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tabs_fts_au
        AFTER UPDATE ON tabs
        BEGIN
            DELETE FROM tabs_fts WHERE rowid = old.id;
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('new.id')};
        END
    `);

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tab_items_fts_ai
        AFTER INSERT ON tab_items
        BEGIN
            INSERT INTO tab_items_fts(rowid, title, url)
            VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.url, ''));

            DELETE FROM tabs_fts WHERE rowid = new.tab_id;
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('new.tab_id')};
        END
    `);

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tab_items_fts_ad
        AFTER DELETE ON tab_items
        BEGIN
            DELETE FROM tab_items_fts WHERE rowid = old.id;

            DELETE FROM tabs_fts WHERE rowid = old.tab_id;
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('old.tab_id')};
        END
    `);

    await knex.raw(`
        CREATE TRIGGER IF NOT EXISTS tab_items_fts_au
        AFTER UPDATE ON tab_items
        BEGIN
            DELETE FROM tab_items_fts WHERE rowid = old.id;
            INSERT INTO tab_items_fts(rowid, title, url)
            VALUES (new.id, COALESCE(new.title, ''), COALESCE(new.url, ''));

            DELETE FROM tabs_fts WHERE rowid IN (old.tab_id, new.tab_id);
            INSERT INTO tabs_fts(rowid, title, trigger_text, items)
            ${tabsFtsSelect('old.tab_id, new.tab_id')};
        END
    `);
}

export async function down(knex: Knex): Promise<void> {
    // Restore only what this baseline added to a previously migrated installation.
    const previous = (await knex.schema.hasTable('knex_migrations'))
        ? await knex('knex_migrations').orderBy('id', 'desc').first<{ name: string }>('name')
        : undefined;

    const version = previous?.name.slice(0, 14) ?? '';

    if (version < '20260515120000') {
        for (const trigger of TRIGGERS) {
            await knex.raw(`DROP TRIGGER IF EXISTS ${trigger}`);
        }

        for (const table of FTS_TABLES) {
            await knex.raw(`DROP TABLE IF EXISTS ${table}`);
        }
    } else if (version < '20261210010000') {
        await knex.raw('DROP TRIGGER bangs_fts_au');
        await createUpdateTrigger(knex, BANGS_FTS, '');
    }

    if (version < '20260627010000') {
        await knex.raw('DROP INDEX IF EXISTS notes_visible_user_pinned_created_idx');
    }

    if (version < '20251227171114') {
        await knex.schema.dropTableIfExists('settings');
    }

    if (version) {
        if (version < '20260102062034') {
            await knex.raw('ALTER TABLE users DROP COLUMN theme');
        }

        return;
    }

    for (const table of [
        'reminders',
        'tab_items',
        'tabs',
        'notes',
        'bangs',
        'bookmarks',
        'users',
        'sessions',
    ]) {
        await knex.schema.dropTableIfExists(table);
    }
}
