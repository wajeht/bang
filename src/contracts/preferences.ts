import { z } from 'zod';

export const searchProviders = ['duckduckgo', 'google', 'yahoo', 'bing'] as const;
export type SearchProvider = (typeof searchProviders)[number];

export const themes = ['system', 'light', 'dark'] as const;

export const timezones = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Asia/Tokyo',
    'Asia/Shanghai',
    'Asia/Kolkata',
    'Australia/Sydney',
] as const;

export const frequencies = ['daily', 'weekly', 'monthly'] as const;
export type Frequency = (typeof frequencies)[number];

/** What each list can show, in order. */
export const columns = {
    actions: ['name', 'trigger', 'url', 'type', 'usageCount', 'lastUsedAt', 'createdAt'],
    bookmarks: ['title', 'url', 'createdAt'],
    notes: ['title', 'content', 'createdAt'],
    tabs: ['title', 'trigger', 'itemCount', 'createdAt'],
    reminders: ['title', 'content', 'schedule', 'dueAt', 'createdAt'],
    users: ['username', 'email', 'isAdmin', 'verifiedAt', 'createdAt'],
} as const;
export type Section = keyof typeof columns;

/** A time of day such as 09:00. */
export const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

function listPreferences<const T extends readonly [string, ...string[]]>(names: T) {
    return z.strictObject({
        columns: z.array(z.enum(names)).min(1),
        perPage: z.int().min(1).max(500),
    });
}

export const preferences = z.strictObject({
    actions: listPreferences(columns.actions),
    bookmarks: listPreferences(columns.bookmarks),
    notes: listPreferences(columns.notes).extend({ view: z.enum(['table', 'card']) }),
    tabs: listPreferences(columns.tabs),
    reminders: listPreferences(columns.reminders).extend({
        /** When `!remind` doesn't say when. */
        frequency: z.enum(frequencies),
        time: clockTime,
    }),
    users: listPreferences(columns.users),
});
export type Preferences = z.infer<typeof preferences>;

export const defaultPreferences: Preferences = {
    actions: { columns: [...columns.actions], perPage: 25 },
    bookmarks: { columns: [...columns.bookmarks], perPage: 25 },
    notes: { columns: [...columns.notes], perPage: 25, view: 'table' },
    tabs: { columns: [...columns.tabs], perPage: 25 },
    reminders: { columns: [...columns.reminders], perPage: 25, frequency: 'daily', time: '09:00' },
    users: { columns: [...columns.users], perPage: 25 },
};
