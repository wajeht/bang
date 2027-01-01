import { isWebUrl } from '../../../contracts/fields.ts';
import type { Frequency } from '../../../contracts/preferences.ts';
import { frequencies } from '../../../contracts/preferences.ts';
import type { ReminderInput, Schedule } from '../../../contracts/reminders.ts';
import { rejectInvalid } from '../../errors.ts';

/** Splits `!g cats` into its trigger and the rest. */
export function parseQuery(q: string) {
    const text = q.trim();
    const trigger = /^[!@]\S+/.exec(text)?.[0];
    return { trigger, rest: text.slice(trigger?.length ?? 0).trim() };
}

/** Finds the first web address in a text. `example.com` counts as one, too. */
export function takeUrl(text: string) {
    const words = text.split(/\s+/).filter(Boolean);
    const index = words.findIndex(isWebUrl);
    const domain = /^[a-z0-9][\w.-]*\.[a-z]{2,}(?:[:/?#]\S*)?$/i;
    const position =
        index >= 0
            ? index
            : words.findIndex((word) => domain.test(word) && isWebUrl('https://' + word));
    const word = words[position];
    if (!word) return { rest: text.trim() };
    const rest = words.toSpliced(position, 1).join(' ');
    return { url: isWebUrl(word) ? word : 'https://' + word, rest };
}

/** `--hide` may stand anywhere. */
export function takeHide(text: string) {
    const rest = text.replace(/(^|\s)--hide(?=\s|$)/, '$1').trim();
    return { hidden: rest !== text.trim(), rest };
}

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

interface Clock {
    readonly now: number;
    readonly timezone: string;
    /** When the day's reminders are due. */
    readonly time: string;
}

/** Understands daily, 2026-01-31, 1/31/2026 and jan-31. */
export function parseWhen(word: string, { now, timezone, time }: Clock): Schedule | undefined {
    const text = word.toLowerCase();
    const frequency = frequencies.find((name) => name === text);
    if (frequency) return { frequency };

    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
    const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
    const short = /^([a-z]{3})-(\d{1,2})$/.exec(text);
    const month = short ? months.indexOf(short[1] ?? '') + 1 : Number(iso?.[2] ?? us?.[1]);
    const day = Number(iso?.[3] ?? us?.[2] ?? short?.[2]);
    if (!month || !day) return;
    const today = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timezone);
    try {
        const year = Number(iso?.[1] ?? us?.[3] ?? today.year);
        let date = Temporal.PlainDate.from({ year, month, day }, { overflow: 'reject' });
        const due = date.toZonedDateTime({ timeZone: timezone, plainTime: time });
        // Without a year it means the next time this day comes around.
        if (short && due.epochMilliseconds <= now) date = date.add({ years: 1 });
        return { date: date.toString() };
    } catch {
        rejectInvalid(`There is no ${word}.`);
    }
}

/** Reads `[when] title [| content]`, `when | title [| content]` or just an address. */
export function parseReminder(
    text: string,
    { frequency, ...clock }: Clock & { readonly frequency: Frequency },
): Omit<ReminderInput, 'title'> & { title?: string } {
    const [first = ''] = text.split(/[\s|]/, 1);
    const when = parseWhen(first, clock);
    const schedule = when ?? { frequency };
    const rest = when ? text.slice(first.length).trim() : text;
    const parts = rest
        .replace(/^\|/, '')
        .split('|')
        .map((part) => part.trim());
    if (parts.length > 1) {
        const [title, ...content] = parts;
        return { title: title || undefined, content: content.join(' | '), schedule };
    }
    const { url, rest: title } = takeUrl(parts[0] ?? '');
    return { title: title || undefined, content: url, schedule };
}
