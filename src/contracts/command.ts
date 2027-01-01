import { z } from 'zod';

/** What the search box can do besides searching. Nobody can use these as their own trigger. */
export const systemTriggers = [
    '!add',
    '!bm',
    '!del',
    '!edit',
    '!find',
    '!note',
    '!remind',
] as const;

export function isSystemTrigger(trigger: string) {
    return systemTriggers.some((reserved) => reserved === trigger);
}

export const commandRequest = z.strictObject({ q: z.string().trim().min(1).max(100_000) });

export const noticeCookie = 'notice';

/** Why a search stopped on its way. The server leaves it in a cookie for the next page. */
export const notice = z.object({
    reason: z.enum(['error', 'locked', 'limit', 'confirm']),
    message: z.string(),
    /** Seconds until the search may go on. */
    wait: z.number().default(0),
});
export type Notice = z.infer<typeof notice>;
