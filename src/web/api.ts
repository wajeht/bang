import { hc } from 'hono/client';
import type { createApi } from '../http/routes/index.ts';

export const api = hc<ReturnType<typeof createApi>>('/api');
