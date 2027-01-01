import { z } from 'zod';
import { hasChange } from './fields.ts';
import { preferences, searchProviders, themes, timezones } from './preferences.ts';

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

export const accountChange = z
    .strictObject({
        username: z.string().trim().min(1).max(50),
        email,
        searchProvider: z.enum(searchProviders),
        autocomplete: z.boolean(),
        timezone: z.enum(timezones),
        theme: z.enum(themes),
    })
    .partial()
    .refine(hasChange, 'Nothing changed.');
export type AccountChange = z.infer<typeof accountChange>;

/** Each list replaces its own preferences as a whole. */
export const preferencesChange = preferences.partial().refine(hasChange, 'Nothing changed.');
export type PreferencesChange = z.infer<typeof preferencesChange>;

const password = z.string().max(200);
export const hiddenPasswordChange = z.strictObject({
    current: password.optional(),
    password: password.refine((value) => value.length >= 4, 'Use at least 4 characters.'),
});
export type HiddenPasswordChange = z.infer<typeof hiddenPasswordChange>;
export const hiddenPasswordRemoval = z.strictObject({ current: password });

export const apiKey = z.strictObject({ name: z.string().trim().min(1).max(80) });
