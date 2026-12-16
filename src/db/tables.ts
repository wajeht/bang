import type { Action, Bookmark, Note, Reminder, Tab, TabItem, User } from '../type.js';

/** Row shape of the `settings` key-value table. */
export interface SettingRecord {
    key: string;
    value: string;
    created_at?: string;
    updated_at?: string;
}

/** Row shape of the `sessions` table used by the session store. */
export interface SessionRecord {
    sid: string;
    sess: string;
    expired: string;
}

/** Row shape of the `bangs_fts` virtual table. */
export interface BangsFtsRecord {
    rowid: number;
    name: string;
    trigger_text: string;
    url: string;
}

/** Row shape of the `bookmarks_fts` virtual table. */
export interface BookmarksFtsRecord {
    rowid: number;
    title: string;
    url: string;
}

/** Row shape of the `notes_fts` virtual table. */
export interface NotesFtsRecord {
    rowid: number;
    title: string;
    body: string;
}

/** Row shape of the `reminders_fts` virtual table. */
export interface RemindersFtsRecord {
    rowid: number;
    title: string;
    body: string;
    frequency: string;
}

/** Row shape of the `tab_items_fts` virtual table. */
export interface TabItemsFtsRecord {
    rowid: number;
    title: string;
    url: string;
}

/** Row shape of the `tabs_fts` virtual table. */
export interface TabsFtsRecord {
    rowid: number;
    title: string;
    trigger_text: string;
    items: string;
}

declare module 'knex/types/tables.js' {
    interface Tables {
        bangs: Action;
        bangs_fts: BangsFtsRecord;
        bookmarks: Bookmark;
        bookmarks_fts: BookmarksFtsRecord;
        notes: Note;
        notes_fts: NotesFtsRecord;
        reminders: Reminder;
        reminders_fts: RemindersFtsRecord;
        sessions: SessionRecord;
        settings: SettingRecord;
        tab_items: TabItem;
        tab_items_fts: TabItemsFtsRecord;
        tabs: Tab;
        tabs_fts: TabsFtsRecord;
        users: User;
    }
}
