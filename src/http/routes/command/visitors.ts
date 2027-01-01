import type { Notice } from '../../../contracts/command.ts';

const limit = 60;
const stepSeconds = 5;
const maxSeconds = 60;
const dayMs = 86_400_000;

/** People without an account may search, but a lot of searches gets slow. */
export function createVisitors() {
    const visitors = new Map<string, { used: number; since: number }>();
    return {
        /** Counts a search and says so now and then. */
        count(address: string, now = Date.now()): Notice | undefined {
            for (const [key, { since }] of visitors) {
                if (now - since < dayMs) break;
                visitors.delete(key);
            }
            const visitor = visitors.get(address) ?? { used: 0, since: now };
            visitors.set(address, visitor);
            const used = ++visitor.used;
            if (used > limit) {
                const wait = Math.min((used - limit) * stepSeconds, maxSeconds);
                return {
                    reason: 'limit',
                    message: `You used your ${limit} searches for today, so this one takes ${wait} seconds. Log in to search without limits.`,
                    wait,
                };
            }
            if (used % 10 > 0) return;
            return {
                reason: 'limit',
                message: `You used ${used} of ${limit} searches for today. Log in to search without limits.`,
                wait: 0,
            };
        },
    };
}
