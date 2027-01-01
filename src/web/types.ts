import type { InferResponseType } from 'hono/client';
import type { api } from './api.ts';

export type Account = NonNullable<InferResponseType<typeof api.auth.me.$get>['user']>;
export type Action = InferResponseType<typeof api.actions.$get>['rows'][number];
export type Bookmark = InferResponseType<typeof api.bookmarks.$get>['rows'][number];
export type Site = InferResponseType<typeof api.site.$get>;
