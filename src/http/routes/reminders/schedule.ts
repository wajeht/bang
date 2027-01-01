import type { Frequency } from '../../../contracts/preferences.ts';
import type { Schedule } from '../../../contracts/reminders.ts';
import { rejectInvalid } from '../../errors.ts';

function localTime(time: number, timezone: string) {
    return Temporal.Instant.fromEpochMilliseconds(time).toZonedDateTimeISO(timezone);
}

function firstDay(frequency: Frequency, day: Temporal.PlainDate) {
    if (frequency === 'weekly') return day.add({ days: (6 - day.dayOfWeek + 7) % 7 });
    if (frequency === 'monthly') return day.with({ day: 1 });
    return day;
}

const steps = { daily: { days: 1 }, weekly: { weeks: 1 }, monthly: { months: 1 } };

/** The next day, Saturday or first of the month at that time, which is never `after` itself. */
export function nextDue(frequency: Frequency, after: number, time: string, timezone: string) {
    let day = firstDay(frequency, localTime(after, timezone).toPlainDate());
    for (;;) {
        const due = day.toZonedDateTime({ timeZone: timezone, plainTime: time }).epochMilliseconds;
        if (due > after) return due;
        day = day.add(steps[frequency]);
    }
}

/** When a reminder that was just set is due for the first time. */
export function firstDue(schedule: Schedule, now: number, usualTime: string, timezone: string) {
    const time = schedule.time ?? usualTime;
    const today = localTime(now, timezone).toPlainDate();
    if ('date' in schedule) {
        const due = Temporal.PlainDate.from(schedule.date).toZonedDateTime({
            timeZone: timezone,
            plainTime: time,
        }).epochMilliseconds;
        return due > now ? due : rejectInvalid('Choose a time that is still to come.');
    }
    // A daily reminder starts tomorrow, even if its time is still to come today.
    const start = today.toZonedDateTime({ timeZone: timezone, plainTime: time }).epochMilliseconds;
    const after = schedule.frequency === 'daily' ? Math.max(now, start) : now;
    return nextDue(schedule.frequency, after, time, timezone);
}

/** A recurring reminder keeps its time of day, also when the clocks change. */
export function followingDue(frequency: Frequency, dueAt: number, now: number, timezone: string) {
    const time = localTime(dueAt, timezone).toPlainTime().toString({ smallestUnit: 'minute' });
    return nextDue(frequency, Math.max(dueAt, now), time, timezone);
}
