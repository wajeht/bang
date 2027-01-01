import { sql, type SQL } from 'drizzle-orm';
import {
    check,
    index,
    integer,
    sqliteTable,
    text,
    unique,
    type AnySQLiteColumn,
} from 'drizzle-orm/sqlite-core';
import { actionTypes } from '../../contracts/actions.ts';
import {
    defaultPreferences,
    frequencies,
    searchProviders,
    themes,
    timezones,
    type Preferences,
} from '../../contracts/preferences.ts';

const id = () => integer('id').primaryKey({ autoIncrement: true });
const now = (name: string) =>
    integer(name)
        .notNull()
        .default(sql`(unixepoch('subsec') * 1000)`);
const dates = () => ({
    createdAt: now('created_at'),
    updatedAt: now('updated_at').$onUpdate(() => Date.now()),
});
const flag = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false);
const userId = () =>
    integer('user_id')
        .notNull()
        .references(() => users.id, { onDelete: 'cascade' });

function isOneOf(column: AnySQLiteColumn, values: readonly string[]): SQL {
    return sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;
}

export const users = sqliteTable(
    'users',
    {
        id: id(),
        email: text('email').notNull().unique(),
        username: text('username').notNull().unique(),
        isAdmin: flag('is_admin'),
        verifiedAt: integer('verified_at'),
        searchProvider: text('search_provider', { enum: searchProviders })
            .notNull()
            .default('duckduckgo'),
        /** Suggests the person's own things in the search box. */
        autocomplete: flag('autocomplete'),
        timezone: text('timezone', { enum: timezones }).notNull().default('UTC'),
        theme: text('theme', { enum: themes }).notNull().default('system'),
        /** Protects hidden actions, bookmarks and notes. */
        hiddenPasswordHash: text('hidden_password_hash'),
        preferences: text('preferences', { mode: 'json' })
            .$type<Preferences>()
            .notNull()
            .$defaultFn(() => defaultPreferences),
        ...dates(),
    },
    (t) => [
        check('search_provider_known', isOneOf(t.searchProvider, searchProviders)),
        check('theme_known', isOneOf(t.theme, themes)),
    ],
);

/** Emailed links that sign someone in once. */
export const loginLinks = sqliteTable(
    'login_links',
    {
        tokenHash: text('token_hash').primaryKey(),
        userId: userId(),
        /** The page to open after signing in. */
        next: text('next').notNull(),
        expiresAt: integer('expires_at').notNull(),
    },
    (t) => [index('login_links_user').on(t.userId)],
);

/** Signed-in browsers. */
export const logins = sqliteTable(
    'logins',
    {
        tokenHash: text('token_hash').primaryKey(),
        userId: userId(),
        /** Hidden things are visible until then. */
        unlockedUntil: integer('unlocked_until').notNull().default(0),
        expiresAt: integer('expires_at').notNull(),
        createdAt: now('created_at'),
    },
    (t) => [index('logins_user').on(t.userId)],
);

export const apiKeys = sqliteTable(
    'api_keys',
    {
        id: id(),
        userId: userId(),
        name: text('name').notNull(),
        keyHash: text('key_hash').notNull().unique(),
        ending: text('ending').notNull(),
        lastUsedAt: integer('last_used_at'),
        createdAt: now('created_at'),
    },
    (t) => [index('api_keys_user').on(t.userId)],
);

/** Someone's own search shortcuts. */
export const actions = sqliteTable(
    'actions',
    {
        id: id(),
        userId: userId(),
        name: text('name').notNull(),
        /** Starts with an exclamation mark. */
        trigger: text('trigger').notNull(),
        url: text('url').notNull(),
        type: text('type', { enum: actionTypes }).notNull(),
        hidden: flag('hidden'),
        usageCount: integer('usage_count').notNull().default(0),
        lastUsedAt: integer('last_used_at'),
        ...dates(),
    },
    (t) => [
        unique('actions_user_trigger').on(t.userId, t.trigger),
        check('action_type_known', isOneOf(t.type, actionTypes)),
        check('only_redirects_hide', sql`${t.hidden} = 0 or ${t.type} = 'redirect'`),
    ],
);

export const bookmarks = sqliteTable(
    'bookmarks',
    {
        id: id(),
        userId: userId(),
        title: text('title').notNull(),
        url: text('url').notNull(),
        pinned: flag('pinned'),
        hidden: flag('hidden'),
        ...dates(),
    },
    (t) => [index('bookmarks_user_url').on(t.userId, t.url)],
);

export const notes = sqliteTable(
    'notes',
    {
        id: id(),
        userId: userId(),
        title: text('title').notNull(),
        content: text('content').notNull(),
        pinned: flag('pinned'),
        hidden: flag('hidden'),
        ...dates(),
    },
    (t) => [index('notes_user').on(t.userId)],
);

/** Groups of pages that open together. */
export const tabs = sqliteTable(
    'tabs',
    {
        id: id(),
        userId: userId(),
        title: text('title').notNull(),
        trigger: text('trigger').notNull(),
        ...dates(),
    },
    (t) => [unique('tabs_user_trigger').on(t.userId, t.trigger)],
);

export const tabItems = sqliteTable(
    'tab_items',
    {
        id: id(),
        tabId: integer('tab_id')
            .notNull()
            .references(() => tabs.id, { onDelete: 'cascade' }),
        title: text('title').notNull(),
        url: text('url').notNull(),
        ...dates(),
    },
    (t) => [index('tab_items_tab').on(t.tabId)],
);

export const reminders = sqliteTable(
    'reminders',
    {
        id: id(),
        userId: userId(),
        title: text('title').notNull(),
        content: text('content').notNull().default(''),
        /** Without one it is sent once and then deleted. */
        frequency: text('frequency', { enum: frequencies }),
        dueAt: integer('due_at').notNull(),
        ...dates(),
    },
    (t) => [
        index('reminders_user').on(t.userId),
        index('reminders_due').on(t.dueAt),
        check('frequency_known', isOneOf(t.frequency, frequencies)),
    ],
);

/** How this installation looks. There is only one row. */
export const site = sqliteTable(
    'site',
    {
        id: integer('id').primaryKey().default(1),
        name: text('name').notNull().default('Bang'),
        /** Left empty, the configured address counts. */
        url: text('url').notNull().default(''),
        showFooter: integer('show_footer', { mode: 'boolean' }).notNull().default(true),
        showSearch: integer('show_search', { mode: 'boolean' }).notNull().default(true),
        showAbout: integer('show_about', { mode: 'boolean' }).notNull().default(true),
    },
    (t) => [check('one_site', sql`${t.id} = 1`)],
);
