import { z } from 'zod';

export const title = z.string().trim().min(1).max(255);

/** Only web addresses, as `javascript:` ones would run inside Bang. */
export function isWebUrl(value: string) {
    return /^https?:\/\//i.test(value) && URL.canParse(value);
}

export const webUrl = z
    .string()
    .trim()
    .max(10_000)
    .refine(isWebUrl, 'Enter a full address that starts with https://.');

/** Typed with or without the exclamation mark. */
export const trigger = z
    .string()
    .trim()
    .toLowerCase()
    .transform((value) => '!' + value.replace(/^!/, ''))
    .refine((value) => /^![a-z0-9]{1,50}$/.test(value), {
        message: 'A trigger can only have letters and numbers.',
    });

export function hasChange(value: object) {
    return Object.keys(value).length > 0;
}
