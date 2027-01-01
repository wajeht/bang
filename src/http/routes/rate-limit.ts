import type { MiddlewareHandler } from 'hono';
import { clientAddress } from '../utils/address.ts';

const windowMs = 15 * 60_000;

/** Slows down whoever tries passwords or floods inboxes. Counts start over every 15 minutes. */
export function rateLimit(limit: number): MiddlewareHandler {
    let counts = new Map<string, number>();
    let resetAt = 0;
    return async (c, next) => {
        const now = Date.now();
        if (now >= resetAt) {
            counts = new Map();
            resetAt = now + windowMs;
        }
        const address = clientAddress(c);
        const count = (counts.get(address) ?? 0) + 1;
        counts.set(address, count);
        if (count > limit) {
            c.header('Retry-After', String(Math.ceil((resetAt - now) / 1000)));
            return c.json({ error: 'Too many requests. Try again in a few minutes.' }, 429);
        }
        await next();
    };
}
