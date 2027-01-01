import { getConnInfo } from '@hono/bun';
import type { Context } from 'hono';

/** The proxy in front adds the address it saw at the end. */
export function clientAddress(c: Context) {
    const forwarded = c.req.header('X-Forwarded-For')?.split(',').at(-1)?.trim();
    return forwarded || (c.env ? getConnInfo(c).remote.address : undefined) || 'unknown';
}
