import { z } from 'zod';
import { actionTypes } from './actions.ts';
import { title, trigger, webUrl } from './fields.ts';
import { frequencies, preferences, searchProviders, themes, timezones } from './preferences.ts';

export const dataSections = [
    'bookmarks',
    'actions',
    'notes',
    'tabs',
    'reminders',
    'preferences',
] as const;
export type DataSection = (typeof dataSections)[number];

const date = z.iso.datetime().transform((value) => Date.parse(value));
const dates = { createdAt: date, updatedAt: date };
const flags = { pinned: z.boolean(), hidden: z.boolean() };

/** What an export holds and an import takes. Sections that weren't exported are missing. */
export const dataFile = z
    .strictObject({
        version: z.literal(2),
        exportedAt: z.iso.datetime(),
        bookmarks: z.array(z.strictObject({ title, url: webUrl, ...flags, ...dates })),
        actions: z.array(
            z
                .strictObject({
                    name: title,
                    trigger,
                    url: webUrl,
                    type: z.enum(actionTypes),
                    hidden: z.boolean(),
                    usageCount: z.int().min(0),
                    lastUsedAt: date.nullable(),
                    ...dates,
                })
                .refine(({ hidden, type }) => !hidden || type === 'redirect', {
                    message: 'Only redirects can be hidden.',
                }),
        ),
        notes: z.array(
            z.strictObject({ title, content: z.string().max(5_000_000), ...flags, ...dates }),
        ),
        tabs: z.array(
            z.strictObject({
                title,
                trigger,
                items: z.array(z.strictObject({ title, url: webUrl, ...dates })),
                ...dates,
            }),
        ),
        reminders: z.array(
            z.strictObject({
                title,
                content: z.string().max(10_000),
                frequency: z.enum(frequencies).nullable(),
                dueAt: date,
                ...dates,
            }),
        ),
        preferences: z.strictObject({
            username: z.string().trim().min(1).max(50),
            searchProvider: z.enum(searchProviders),
            autocomplete: z.boolean(),
            timezone: z.enum(timezones),
            theme: z.enum(themes),
            lists: preferences,
        }),
    })
    .partial({
        bookmarks: true,
        actions: true,
        notes: true,
        tabs: true,
        reminders: true,
        preferences: true,
    });
export type DataFile = z.infer<typeof dataFile>;

/** Separated by commas. Without any, everything is exported. */
export const exportQuery = z.object({
    sections: z
        .string()
        .default(dataSections.join(','))
        .transform((value) => value.split(','))
        .pipe(z.array(z.enum(dataSections)).min(1)),
});

export const removableSections = [
    'actions',
    'tabs',
    'bookmarks',
    'notes',
    'reminders',
    'apiKeys',
] as const;
export type RemovableSection = (typeof removableSections)[number];

/** Typed by hand, as nothing of this can be undone. */
function confirmation(text: string) {
    return z.string().refine((value) => value === text, `Type “${text}” to confirm.`);
}

export const removeDataText = 'DELETE DATA';
export const dataRemoval = z.strictObject({
    sections: z.array(z.enum(removableSections)).min(1),
    confirmation: confirmation(removeDataText),
});

export const removeAccountText = 'DELETE ACCOUNT';
export const accountRemoval = z.strictObject({
    confirmation: confirmation(removeAccountText),
    /** Emailed before the account is gone. */
    exports: z.array(z.enum(['json', 'html'])).default([]),
});
export type AccountRemoval = z.infer<typeof accountRemoval>;
