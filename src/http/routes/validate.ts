import { zValidator } from '@hono/zod-validator';
import type { z } from 'zod';
import { rejectInvalid } from '../errors.ts';

interface Result {
    readonly success: boolean;
    readonly error?: { readonly issues: readonly z.core.$ZodIssue[] };
}

/** Says which field to look at, as zod's own messages are for developers. */
function checkInput({ success, error }: Result) {
    if (success) return;
    const issue = error?.issues[0];
    const field = issue?.path[0]?.toString();
    const message = field ? `Check the ${field}.` : 'Invalid request.';
    rejectInvalid(issue?.code === 'custom' ? issue.message : message);
}

export function jsonBody<T extends z.ZodType>(schema: T) {
    return zValidator('json', schema, checkInput);
}

export function queryInput<T extends z.ZodType>(schema: T) {
    return zValidator('query', schema, checkInput);
}
