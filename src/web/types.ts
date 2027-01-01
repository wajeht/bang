import type { InferResponseType } from 'hono/client';
import type { api } from './api.ts';

export type Account = NonNullable<InferResponseType<typeof api.auth.me.$get>['user']>;
export type Site = InferResponseType<typeof api.site.$get>;
