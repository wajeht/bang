import type { InferResponseType } from 'hono/client';
import type { api } from './api.ts';

export type Account = NonNullable<InferResponseType<typeof api.auth.me.$get>['user']>;
export type Action = InferResponseType<typeof api.actions.$get>['rows'][number];
export type Bookmark = InferResponseType<typeof api.bookmarks.$get>['rows'][number];
/** Lists only have the start of a note. */
export type NoteRow = InferResponseType<typeof api.notes.$get>['rows'][number];
export type Note = InferResponseType<(typeof api.notes)[':id']['$get']>;
export type Reminder = InferResponseType<typeof api.reminders.$get>['rows'][number];
export type TabGroup = InferResponseType<typeof api.tabs.$get>['rows'][number];
export type TabItem = TabGroup['items'][number];
export type Site = InferResponseType<typeof api.site.$get>;
