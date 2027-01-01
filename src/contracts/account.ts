import { z } from 'zod';

export const email = z.string().trim().toLowerCase().max(254).pipe(z.email());

/** Only a path within Bang, so a link can't send people elsewhere. */
const localPath = z
    .string()
    .max(2000)
    .regex(/^\/(?![/\\])/);

export const loginRequest = z.strictObject({
    email,
    next: localPath.catch('/actions').default('/actions'),
    captcha: z.string().max(2000).optional(),
});

export const loginToken = z.strictObject({ token: z.string().min(1).max(200) });

export const unlockRequest = z.strictObject({ password: z.string().min(1).max(200) });
